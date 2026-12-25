/** Records every call, and refuses what a real canvas would refuse or silently drop. */
export const recorder = (): {
  g: CanvasRenderingContext2D;
  calls: string[];
  depth: () => number;
} => {
  const calls: string[] = [];
  let depth = 0;
  const g = new Proxy({} as Record<string, unknown>, {
    set: (_, name, value) => {
      if (/NaN|undefined|Infinity/.test(String(value)))
        throw new Error(`bad ${String(name)}: ${String(value)}`);
      calls.push(`${String(name)}=${String(value)}`);
      return true;
    },
    get:
      (_, name) =>
      (...args: unknown[]) => {
        for (const arg of args)
          if (typeof arg === "number" && !Number.isFinite(arg))
            throw new Error(`${String(name)}(${args.join()})`);
        if (name === "ellipse" && ((args[2] as number) < 0 || (args[3] as number) < 0))
          throw new Error(`negative radius: ${args.join()}`);
        if (name === "save") depth++;
        if (name === "restore") depth--;
        calls.push(`${String(name)}(${args.join()})`);
        if (name === "measureText") return { width: String(args[0]).length * 40 };
        if (name === "createLinearGradient") return { addColorStop: () => undefined };
        return undefined;
      },
  });
  return { g: g as unknown as CanvasRenderingContext2D, calls, depth: () => depth };
};
