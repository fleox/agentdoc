// Code-split route elements: heavy pages (editor = Tiptap, preview /
// publish = the site renderer) load on first visit. Layout wraps routes
// in <Suspense>.
import { createElement, lazy, type ComponentType, type ReactNode } from "react";

export function lazyPage<M extends Record<string, unknown>>(load: () => Promise<M>, name: keyof M): ReactNode {
  const Component = lazy(async () => ({ default: (await load())[name] as ComponentType }));
  return createElement(Component);
}
