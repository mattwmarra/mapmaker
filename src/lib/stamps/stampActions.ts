import type { Action } from "$lib/actions/action";
import { QUARTER_TURN, ROTATION_SNAP } from "$lib/edit/transform";
import type { Orientation } from "./orientation";
import type { PlaceOrder } from "./placeOrder";

// R turns the next stamp a quarter turn clockwise and Shift+R back, since most furniture sits square to the walls and
// the grid. Alt turns by 15 degrees instead, for the odd chair or crate set at an angle.
export function stampActions(orientation: Orientation, order: PlaceOrder): Action[] {
  const placing = (id: string, label: string, key: string, run: () => void, more?: Partial<Action>): Action => ({
    id: `stamp.${id}`,
    label,
    group: "Place",
    scopes: ["place.placing"],
    keys: [key],
    run,
    ...more,
  });
  const fromGroup = { enabled: () => order.varied, repeat: true };
  return [
    placing("turn", "Turn", "KeyR", () => orientation.turn(QUARTER_TURN)),
    placing("turnBack", "Turn Back", "Shift+KeyR", () => orientation.turn(-QUARTER_TURN)),
    placing("tilt", "Turn 15°", "Alt+KeyR", () => orientation.turn(ROTATION_SNAP)),
    placing("tiltBack", "Turn Back 15°", "Alt+Shift+KeyR", () => orientation.turn(-ROTATION_SNAP)),
    placing("flip", "Flip", "KeyF", () => orientation.flip()),
    placing("previous", "Previous Asset", "BracketLeft", () => order.back(), {
      ...fromGroup,
      description: "Back through the group's draws, to the stamp just placed and before",
    }),
    placing("next", "Next Asset", "BracketRight", () => order.forward(), {
      ...fromGroup,
      description: "Another from the group without placing this one",
    }),
  ];
}
