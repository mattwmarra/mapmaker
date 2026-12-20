use std::fs;
use std::path::PathBuf;

use image::codecs::jpeg::JpegEncoder;
use image::imageops::{self, FilterType};
use image::{ImageResult, Rgb, RgbImage, RgbaImage};
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::export::{ExportImage, take_image};
use crate::pdf::{self, Jpeg, Page, Rect};

const MM_PER_INCH: f64 = 25.4;
// Room for the marks around the map, and wider than the edge most printers cannot reach.
const MARGIN: f64 = 0.5;
const JPEG_QUALITY: u8 = 85;
// The overview only needs enough detail to tell the rooms apart.
const OVERVIEW_DPI: f64 = 100.0;

#[derive(Clone, Copy, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Paper {
    #[default]
    Letter,
    A4,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Sheets {
    paper: Paper,
    landscape: bool,
    overlap_mm: f64,
}

// A square prints an inch wide, so map sizes in squares and paper sizes in inches are the same unit.
struct Layout {
    paper: (f64, f64),
    // How many squares of its own each sheet holds, across and down.
    stride: (u32, u32),
    overlap: f64,
    columns: u32,
    rows: u32,
}

impl Layout {
    fn new(sheets: &Sheets, map: (f64, f64)) -> Self {
        let (width, height) = match sheets.paper {
            Paper::Letter => (8.5, 11.0),
            Paper::A4 => (210.0 / MM_PER_INCH, 297.0 / MM_PER_INCH),
        };
        let paper = if sheets.landscape { (height, width) } else { (width, height) };
        let overlap = sheets.overlap_mm / MM_PER_INCH;
        let squares = |side: f64| (side - 2.0 * MARGIN - overlap).floor() as u32;
        let stride = (squares(paper.0), squares(paper.1));
        let columns = (map.0 / f64::from(stride.0)).ceil() as u32;
        let rows = (map.1 / f64::from(stride.1)).ceil() as u32;
        Self { paper, stride, overlap, columns, rows }
    }

    fn sheets(&self) -> impl Iterator<Item = (u32, u32)> + use<> {
        let columns = self.columns;
        (0..self.rows).flat_map(move |row| (0..columns).map(move |column| (column, row)))
    }

    // The squares a sheet holds before the overlap is added.
    fn own(&self, column: u32, row: u32) -> Rect {
        let (width, height) = (f64::from(self.stride.0), f64::from(self.stride.1));
        Rect { x: f64::from(column) * width, y: f64::from(row) * height, width, height }
    }

    // What a sheet prints: its own squares plus half the overlap past each side, so the grid line at every seam falls
    // inside the overlap and prints on both sheets.
    fn area(&self, column: u32, row: u32) -> Rect {
        let own = self.own(column, row);
        let half = self.overlap / 2.0;
        Rect { x: own.x - half, y: own.y - half, width: own.width + self.overlap, height: own.height + self.overlap }
    }

    // Where every sheet's area starts on the paper, centered on it.
    fn origin(&self) -> (f64, f64) {
        let area = self.area(0, 0);
        ((self.paper.0 - area.width) / 2.0, (self.paper.1 - area.height) / 2.0)
    }

    // The seams a sheet shares with its neighbors, in squares from the map's left and top.
    fn seams(&self, column: u32, row: u32) -> (Vec<f64>, Vec<f64>) {
        let inner = |index: u32, count: u32, stride: u32| {
            [index, index + 1].into_iter().filter(|&i| i > 0 && i < count).map(|i| f64::from(i * stride)).collect()
        };
        (inner(column, self.columns, self.stride.0), inner(row, self.rows, self.stride.1))
    }
}

// Columns are lettered like a spreadsheet's, on past Z to AA, and rows numbered from 1.
fn sheet_name(column: u32, row: u32) -> String {
    let mut letters = String::new();
    let mut n = column + 1;
    while n > 0 {
        n -= 1;
        letters.insert(0, char::from(b'A' + (n % 26) as u8));
        n /= 26;
    }
    format!("{letters}{}", row + 1)
}

// Paper is white and JPEG has no alpha, so whatever the map leaves clear prints as bare paper.
fn on_white(image: &RgbaImage) -> RgbImage {
    RgbImage::from_fn(image.width(), image.height(), |x, y| {
        let [r, g, b, a] = image.get_pixel(x, y).0.map(u32::from);
        let over = |c: u32| ((c * a + 255 * (255 - a) + 127) / 255) as u8;
        Rgb([over(r), over(g), over(b)])
    })
}

// A sheet of one flat color, the map's background or bare paper, has nothing on it worth printing.
fn is_blank(image: &RgbImage) -> bool {
    image.pixels().all(|pixel| pixel == image.get_pixel(0, 0))
}

fn jpeg(image: &RgbImage) -> ImageResult<Jpeg> {
    let mut data = Vec::new();
    JpegEncoder::new_with_quality(&mut data, JPEG_QUALITY).encode_image(image)?;
    Ok(Jpeg { data, width: image.width(), height: image.height() })
}

// The part of the map a sheet's area covers, snapped to whole pixels, in squares.
fn printed_part(area: Rect, dpi: f64, map: &RgbImage) -> Rect {
    let snap = |squares: f64, pixels: u32| (squares * dpi).round().clamp(0.0, f64::from(pixels)) / dpi;
    let (x, y) = (snap(area.x, map.width()), snap(area.y, map.height()));
    let right = snap(area.x + area.width, map.width());
    let bottom = snap(area.y + area.height, map.height());
    Rect { x, y, width: right - x, height: bottom - y }
}

fn crop(map: &RgbImage, part: Rect, dpi: f64) -> RgbImage {
    let pixels = |squares: f64| (squares * dpi).round() as u32;
    imageops::crop_imm(map, pixels(part.x), pixels(part.y), pixels(part.width), pixels(part.height)).to_image()
}

// A cross in a circle off each corner, for lining sheets up by eye, and ticks off the ends of every seam to trim along.
fn draw_marks(page: &mut Page, layout: &Layout, column: u32, row: u32) {
    let (left, top) = layout.origin();
    let area = layout.area(column, row);
    let (right, bottom) = (left + area.width, top + area.height);
    page.pen(0.0, 0.5);
    for (x, y) in [(left, top), (right, top), (left, bottom), (right, bottom)] {
        let outward = |at: f64, near: f64| if at == near { at - 0.15 } else { at + 0.15 };
        let center = (outward(x, left), outward(y, top));
        page.circle(center, 0.05);
        page.line((center.0 - 0.09, center.1), (center.0 + 0.09, center.1));
        page.line((center.0, center.1 - 0.09), (center.0, center.1 + 0.09));
    }
    let (seams_x, seams_y) = layout.seams(column, row);
    for seam in seams_x {
        let x = left + seam - area.x;
        page.line((x, top - 0.05), (x, top - 0.25));
        page.line((x, bottom + 0.05), (x, bottom + 0.25));
    }
    for seam in seams_y {
        let y = top + seam - area.y;
        page.line((left - 0.05, y), (left - 0.25, y));
        page.line((right + 0.05, y), (right + 0.25, y));
    }
}

// An inch-long ruler, to check with a real one that the sheet printed at full size.
fn draw_ruler(page: &mut Page, end: (f64, f64)) {
    let (x, y) = end;
    page.pen(0.0, 0.75);
    page.line((x - 1.0, y), (x, y));
    page.line((x - 1.0, y), (x - 1.0, y - 0.08));
    page.line((x - 0.5, y), (x - 0.5, y - 0.05));
    page.line((x, y), (x, y - 0.08));
    page.text((x - 1.5, y), 7.0, false, "1 inch");
}

fn sheet_page(layout: &Layout, column: u32, row: u32, image: Jpeg, part: Rect, grid: bool) -> Page {
    let (left, top) = layout.origin();
    let area = layout.area(column, row);
    let at = |x: f64, y: f64| (left + x - area.x, top + y - area.y);
    let mut page = Page::new(layout.paper.0, layout.paper.1);
    let corner = at(part.x, part.y);
    page.image(image, Rect { x: corner.0, y: corner.1, ..part });
    let (right, bottom) = (part.x + part.width, part.y + part.height);
    if grid {
        page.pen(0.4, 0.5);
        for x in (part.x.ceil() as u32)..=(right.floor() as u32) {
            page.line(at(f64::from(x), part.y), at(f64::from(x), bottom));
        }
        for y in (part.y.ceil() as u32)..=(bottom.floor() as u32) {
            page.line(at(part.x, f64::from(y)), at(right, f64::from(y)));
        }
    }
    let (seams_x, seams_y) = layout.seams(column, row);
    page.pen(0.0, 1.0);
    for x in seams_x {
        page.line(at(x, part.y), at(x, bottom));
    }
    for y in seams_y {
        page.line(at(part.x, y), at(right, y));
    }
    draw_marks(&mut page, layout, column, row);
    page.text((left + 0.1, top - 0.12), 14.0, true, &sheet_name(column, row));
    draw_ruler(&mut page, (left + area.width - 0.1, top - 0.12));
    page
}

// The whole map with every printed sheet's own squares outlined and named, to lay the sheets out by.
fn overview(layout: &Layout, map: &RgbImage, dpi: f64, printed: &[(u32, u32)]) -> ImageResult<Page> {
    let mut page = Page::new(layout.paper.0, layout.paper.1);
    page.pen(0.0, 1.0);
    page.text((MARGIN, MARGIN + 0.1), 14.0, true, "Page layout");
    let sheets = if printed.len() == 1 { "sheet" } else { "sheets" };
    let count = format!("{} {sheets} at 1 inch per square.", printed.len());
    page.text((MARGIN, MARGIN + 0.35), 9.0, false, &format!("{count} Print at 100% (actual size), not fit to page."));
    let trim = "Trim a sheet along its heavy seam line and lay it over the overlap on the next.";
    page.text((MARGIN, MARGIN + 0.52), 9.0, false, trim);
    let top = MARGIN + 0.8;
    let squares = (f64::from(map.width()) / dpi, f64::from(map.height()) / dpi);
    let scale = ((layout.paper.0 - 2.0 * MARGIN) / squares.0).min((layout.paper.1 - top - MARGIN) / squares.1);
    let (width, height) = (squares.0 * scale, squares.1 * scale);
    let pixels = |inches: f64| ((inches * OVERVIEW_DPI).round() as u32).max(1);
    let thumbnail = imageops::resize(map, pixels(width), pixels(height), FilterType::Triangle);
    page.image(jpeg(&thumbnail)?, Rect { x: MARGIN, y: top, width, height });
    for &(column, row) in printed {
        let own = layout.own(column, row);
        let (x, y) = (MARGIN + own.x * scale, top + own.y * scale);
        let (width, height) = (own.width.min(squares.0 - own.x) * scale, own.height.min(squares.1 - own.y) * scale);
        page.pen(0.0, 1.0);
        page.rect(Rect { x, y, width, height }, false);
        let name = sheet_name(column, row);
        // Helvetica Bold's capitals and digits run about two thirds of an em wide.
        let label = Rect { x: x + 0.04, y: y + 0.04, width: name.len() as f64 * 0.093 + 0.08, height: 0.2 };
        page.pen(1.0, 1.0);
        page.rect(label, true);
        page.pen(0.0, 1.0);
        page.text((label.x + 0.04, label.y + 0.15), 10.0, true, &name);
    }
    Ok(page)
}

fn print(map: &RgbaImage, dpi: f64, sheets: &Sheets, grid: bool) -> ImageResult<Vec<u8>> {
    let map = on_white(map);
    let layout = Layout::new(sheets, (f64::from(map.width()) / dpi, f64::from(map.height()) / dpi));
    let mut printed = Vec::new();
    let mut pages = Vec::new();
    for (column, row) in layout.sheets() {
        let part = printed_part(layout.area(column, row), dpi, &map);
        let image = crop(&map, part, dpi);
        if is_blank(&image) {
            continue;
        }
        printed.push((column, row));
        pages.push(sheet_page(&layout, column, row, jpeg(&image)?, part, grid));
    }
    pages.insert(0, overview(&layout, &map, dpi, &printed)?);
    Ok(pdf::write(pages))
}

#[tauri::command(async)]
pub fn finish_print_export(
    image: State<ExportImage>,
    path: PathBuf,
    dpi: u32,
    sheets: Sheets,
    grid: bool,
) -> Result<(), String> {
    let pdf = print(&take_image(&image)?, f64::from(dpi), &sheets, grid).map_err(|e| e.to_string())?;
    fs::write(path, pdf).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    fn letter(landscape: bool) -> Sheets {
        Sheets { paper: Paper::Letter, landscape, overlap_mm: 5.0 }
    }

    // At 10 pixels per square, transparent but for one painted square.
    fn map_with_one_square(width: u32, height: u32, square: (u32, u32)) -> RgbaImage {
        RgbaImage::from_fn(width * 10, height * 10, |x, y| {
            if (x / 10, y / 10) == square { Rgba([200, 30, 30, 255]) } else { Rgba([0, 0, 0, 0]) }
        })
    }

    fn pages(pdf: &[u8]) -> Vec<lopdf::ObjectId> {
        lopdf::Document::load_mem(pdf).unwrap().get_pages().into_values().collect()
    }

    #[test]
    fn fits_whole_squares_and_the_overlap_inside_the_margins() {
        let layout = Layout::new(&letter(false), (20.0, 10.0));

        assert_eq!(layout.stride, (7, 9));
        assert_eq!((layout.columns, layout.rows), (3, 2));
    }

    #[test]
    fn turns_the_sheet_for_landscape() {
        let layout = Layout::new(&letter(true), (20.0, 10.0));

        assert_eq!(layout.stride, (9, 7));
        assert_eq!((layout.columns, layout.rows), (3, 2));
    }

    #[test]
    fn neighboring_sheets_both_print_the_grid_line_at_their_seam() {
        let layout = Layout::new(&Sheets { paper: Paper::A4, landscape: false, overlap_mm: 10.0 }, (20.0, 10.0));
        let (first, second) = (layout.area(0, 0), layout.area(1, 0));

        assert_eq!(layout.stride.0, 6);
        assert!(first.x + first.width > 6.0 && second.x < 6.0);
        assert!((first.x + first.width - second.x - 10.0 / MM_PER_INCH).abs() < 1e-9);
        assert_eq!(layout.seams(1, 0), (vec![6.0, 12.0], vec![]));
    }

    #[test]
    fn names_sheets_by_column_letter_and_row_number() {
        assert_eq!(sheet_name(1, 2), "B3");
        assert_eq!(sheet_name(25, 0), "Z1");
        assert_eq!(sheet_name(26, 0), "AA1");
    }

    #[test]
    fn prints_clear_map_as_white_paper() {
        let clear = RgbaImage::from_pixel(1, 1, Rgba([0, 0, 0, 0]));
        let half = RgbaImage::from_pixel(1, 1, Rgba([0, 0, 0, 128]));

        assert_eq!(on_white(&clear).get_pixel(0, 0), &Rgb([255, 255, 255]));
        assert_eq!(on_white(&half).get_pixel(0, 0), &Rgb([127, 127, 127]));
    }

    #[test]
    fn writes_an_overview_then_a_sheet_for_every_part_of_the_map() {
        let speckled = RgbaImage::from_fn(200, 100, |x, y| Rgba([90, 80, if (x + y) % 7 == 0 { 0 } else { 70 }, 255]));

        assert_eq!(pages(&print(&speckled, 10.0, &letter(false), true).unwrap()).len(), 1 + 6);
    }

    #[test]
    fn skips_sheets_with_nothing_on_them() {
        let pdf = print(&map_with_one_square(20, 10, (15, 4)), 10.0, &letter(false), false).unwrap();

        assert_eq!(pages(&pdf).len(), 1 + 1);
    }

    #[test]
    fn prints_a_square_inside_the_overlap_on_both_sheets() {
        let pdf = print(&map_with_one_square(20, 10, (15, 8)), 10.0, &letter(false), false).unwrap();

        assert_eq!(pages(&pdf).len(), 1 + 2);
    }

    #[test]
    fn writes_a_pdf_that_parses_with_each_sheet_as_a_jpeg_at_paper_size() {
        let pdf = print(&map_with_one_square(20, 10, (1, 1)), 10.0, &letter(false), true).unwrap();
        let document = lopdf::Document::load_mem(&pdf).unwrap();
        let sheet = pages(&pdf)[1];

        let page = document.get_dictionary(sheet).unwrap();
        let media_box = page.get(b"MediaBox").unwrap().as_array().unwrap();
        assert_eq!(media_box.iter().map(|n| n.as_float().unwrap()).collect::<Vec<_>>(), [0.0, 0.0, 612.0, 792.0]);
        let images = document.get_page_images(sheet).unwrap();
        assert_eq!(images.len(), 1);
        assert_eq!((images[0].width, images[0].height), (71, 91));
        assert_eq!(images[0].filters, Some(vec!["DCTDecode".to_string()]));
        assert!(image::load_from_memory(images[0].content).is_ok());
    }
}
