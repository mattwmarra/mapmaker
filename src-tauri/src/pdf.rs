use std::fmt::Write as _;

// PDF measures in points, and a page here is laid out in inches from its top left, the way paper is measured.
const POINTS_PER_INCH: f64 = 72.0;

pub struct Jpeg {
    pub data: Vec<u8>,
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

// One page's drawing, written as PDF operators as it is drawn. Positions are in inches from the top left.
pub struct Page {
    width: f64,
    height: f64,
    content: String,
    images: Vec<Jpeg>,
}

impl Page {
    pub fn new(width: f64, height: f64) -> Self {
        Self { width, height, content: String::new(), images: Vec::new() }
    }

    fn point(&self, x: f64, y: f64) -> (f64, f64) {
        (x * POINTS_PER_INCH, (self.height - y) * POINTS_PER_INCH)
    }

    pub fn image(&mut self, jpeg: Jpeg, at: Rect) {
        let (x, y) = self.point(at.x, at.y + at.height);
        let (width, height) = (at.width * POINTS_PER_INCH, at.height * POINTS_PER_INCH);
        let _ = writeln!(self.content, "q {width:.3} 0 0 {height:.3} {x:.3} {y:.3} cm /Im{} Do Q", self.images.len());
        self.images.push(jpeg);
    }

    // Gray runs from 0, black, to 1, white. Width is in points, as line weights usually are.
    pub fn pen(&mut self, gray: f64, width: f64) {
        let _ = writeln!(self.content, "{gray:.2} G {gray:.2} g {width:.2} w");
    }

    pub fn line(&mut self, from: (f64, f64), to: (f64, f64)) {
        let ((x1, y1), (x2, y2)) = (self.point(from.0, from.1), self.point(to.0, to.1));
        let _ = writeln!(self.content, "{x1:.3} {y1:.3} m {x2:.3} {y2:.3} l S");
    }

    pub fn rect(&mut self, rect: Rect, filled: bool) {
        let (x, y) = self.point(rect.x, rect.y + rect.height);
        let (width, height) = (rect.width * POINTS_PER_INCH, rect.height * POINTS_PER_INCH);
        let _ = writeln!(self.content, "{x:.3} {y:.3} {width:.3} {height:.3} re {}", if filled { "f" } else { "S" });
    }

    // Four Bezier quarters, the usual stand-in for a circle since PDF has no circle of its own. Each quarter runs from
    // the direction (ux, uy) to the one a right angle on.
    pub fn circle(&mut self, center: (f64, f64), radius: f64) {
        const KAPPA: f64 = 0.5523;
        let (cx, cy) = self.point(center.0, center.1);
        let r = radius * POINTS_PER_INCH;
        let k = r * KAPPA;
        let _ = write!(self.content, "{:.3} {cy:.3} m", cx + r);
        for (ux, uy) in [(1.0, 0.0), (0.0, 1.0), (-1.0, 0.0), (0.0, -1.0)] {
            let (vx, vy) = (-uy, ux);
            let (x1, y1) = (cx + r * ux + k * vx, cy + r * uy + k * vy);
            let (x2, y2) = (cx + r * vx + k * ux, cy + r * vy + k * uy);
            let (x3, y3) = (cx + r * vx, cy + r * vy);
            let _ = write!(self.content, " {x1:.3} {y1:.3} {x2:.3} {y2:.3} {x3:.3} {y3:.3} c");
        }
        self.content.push_str(" S\n");
    }

    // The standard Helvetica needs no font embedded, and covers the plain ASCII the marks are written in.
    pub fn text(&mut self, at: (f64, f64), size: f64, bold: bool, text: &str) {
        let (x, y) = self.point(at.0, at.1);
        let escaped = text.replace('\\', "\\\\").replace('(', "\\(").replace(')', "\\)");
        let font = if bold { "F2" } else { "F1" };
        let _ = writeln!(self.content, "BT /{font} {size:.1} Tf {x:.3} {y:.3} Td ({escaped}) Tj ET");
    }
}

// Objects are numbered from 1, in the order they are added.
struct Objects(Vec<Vec<u8>>);

impl Objects {
    fn add(&mut self, body: Vec<u8>) -> usize {
        self.0.push(body);
        self.0.len()
    }

    fn stream(&mut self, dictionary: &str, data: &[u8]) -> usize {
        let mut body = format!("<< {dictionary} /Length {} >>\nstream\n", data.len()).into_bytes();
        body.extend_from_slice(data);
        body.extend_from_slice(b"\nendstream");
        self.add(body)
    }
}

// Written by hand: a print is only pages of JPEG images and a few lines and words, which PDF holds without any library.
pub fn write(pages: Vec<Page>) -> Vec<u8> {
    let mut objects = Objects(Vec::new());
    let catalog = objects.add(Vec::new());
    let tree = objects.add(Vec::new());
    let regular = objects.add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>".to_vec());
    let bold = objects.add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>".to_vec());
    let mut kids = Vec::new();
    for page in pages {
        let mut xobjects = String::new();
        for (index, jpeg) in page.images.iter().enumerate() {
            let dictionary = format!(
                "/Type /XObject /Subtype /Image /Width {} /Height {} /ColorSpace /DeviceRGB /BitsPerComponent 8 \
                 /Filter /DCTDecode",
                jpeg.width, jpeg.height
            );
            let _ = write!(xobjects, "/Im{index} {} 0 R ", objects.stream(&dictionary, &jpeg.data));
        }
        let content = objects.stream("", page.content.as_bytes());
        let (width, height) = (page.width * POINTS_PER_INCH, page.height * POINTS_PER_INCH);
        let dictionary = format!(
            "<< /Type /Page /Parent {tree} 0 R /MediaBox [0 0 {width:.2} {height:.2}] \
             /Resources << /Font << /F1 {regular} 0 R /F2 {bold} 0 R >> /XObject << {xobjects}>> >> \
             /Contents {content} 0 R >>"
        );
        kids.push(objects.add(dictionary.into_bytes()));
    }
    let references: Vec<String> = kids.iter().map(|id| format!("{id} 0 R")).collect();
    let count = kids.len();
    objects.0[tree - 1] = format!("<< /Type /Pages /Kids [{}] /Count {count} >>", references.join(" ")).into_bytes();
    objects.0[catalog - 1] = format!("<< /Type /Catalog /Pages {tree} 0 R >>").into_bytes();

    // The binary comment tells file transfers the file is not text, so they leave its line endings alone.
    let mut out = b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n".to_vec();
    let mut offsets = Vec::new();
    for (index, body) in objects.0.iter().enumerate() {
        offsets.push(out.len());
        out.extend_from_slice(format!("{} 0 obj\n", index + 1).as_bytes());
        out.extend_from_slice(body);
        out.extend_from_slice(b"\nendobj\n");
    }
    let xref = out.len();
    let size = objects.0.len() + 1;
    let mut table = format!("xref\n0 {size}\n0000000000 65535 f \n");
    for offset in offsets {
        // Every entry is exactly 20 bytes, so the space before the line end counts.
        let _ = writeln!(table, "{offset:010} 00000 n ");
    }
    let _ = write!(table, "trailer\n<< /Size {size} /Root {catalog} 0 R >>\nstartxref\n{xref}\n%%EOF\n");
    out.extend_from_slice(table.as_bytes());
    out
}
