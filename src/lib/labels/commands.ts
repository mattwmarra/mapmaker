import { addItems, removeItems, updateItems, type Command } from "$lib/map/commands";
import { labelLayer, type Label, type MapDocument } from "$lib/map/document";

export type LabelProps = Omit<Label, "id">;

const labelsOf = (layerId: string) => (map: MapDocument) => labelLayer(map, layerId).labels;

export const addLabels = (layerId: string, labels: Label[]) => addItems(labelsOf(layerId), labels);
export const removeLabels = (layerId: string, ids: string[]) => removeItems(labelsOf(layerId), ids);
export const updateLabels = (layerId: string, changes: Map<string, Partial<LabelProps>>) =>
  updateItems<Label>(labelsOf(layerId), changes);

export function setGmOnly(layerId: string, gmOnly: boolean): Command {
  let previous: boolean;
  return {
    apply: (map) => {
      const layer = labelLayer(map, layerId);
      previous = layer.gmOnly;
      layer.gmOnly = gmOnly;
    },
    revert: (map) => {
      labelLayer(map, layerId).gmOnly = previous;
    },
  };
}
