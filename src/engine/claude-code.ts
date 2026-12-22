// The JSX factory as the engine's: nested lists flattened, nothing drawn for null, undefined or a boolean, numbers as
// text, and a tag that is a function called with its props.
export function h(tag: unknown, props: Record<string, unknown> | null, ...children: unknown[]): any {
  const all = {
    ...props,
    children: children
      .flat(Infinity)
      .filter(c => c != null && typeof c !== 'boolean')
      .map(c => (typeof c === 'number' ? String(c) : c)),
  }
  return typeof tag === 'function' ? tag(all) : { type: tag, props: all }
}
