import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import ErrorScreen from "../../frontend/src/app/error";

/** No DOM library here: walk the element tree the component returns. */
function find(node: ReactNode, type: string): ReactElement<Record<string, unknown>> | null {
  if (Array.isArray(node)) return node.map((n) => find(n, type)).find(Boolean) ?? null;
  if (!isValidElement<Record<string, unknown>>(node)) return null;
  return node.type === type ? node : find(node.props.children as ReactNode, type);
}

describe("error screen", () => {
  it("retries on click and offers a way home", () => {
    const retry = vi.fn();
    const tree = ErrorScreen({ error: new Error("boom"), retry });
    (find(tree, "button")!.props.onClick as () => void)();
    expect(retry).toHaveBeenCalledOnce();
    expect(find(tree, "a")!.props.href).toBe("/");
  });
});
