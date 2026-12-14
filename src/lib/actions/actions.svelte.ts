import type { Action } from "./action";

// Every feature registers its actions here, so keys, menus, the pie and the palette all reach the same ones.
class Actions {
  all = $state.raw<Action[]>([]);

  // Returns the function that takes them away again, for a component that registers on mount.
  register(actions: Action[]) {
    this.all = [...this.all, ...actions];
    return () => {
      this.all = this.all.filter((a) => !actions.includes(a));
    };
  }

  get(id: string) {
    return this.all.find((a) => a.id === id);
  }
}

export const actions = new Actions();
