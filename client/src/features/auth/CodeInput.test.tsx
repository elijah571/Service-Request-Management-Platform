import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CodeInput } from "./CodeInput";

function Harness({ onComplete }: { onComplete?: (c: string) => void }) {
  const [value, setValue] = useState("");
  return <CodeInput value={value} onChange={setValue} onComplete={onComplete} />;
}

describe("CodeInput", () => {
  it("fills boxes as the user types and fires onComplete on the sixth digit", async () => {
    const onComplete = vi.fn();
    render(<Harness onComplete={onComplete} />);
    const boxes = screen.getAllByRole("textbox");
    const user = userEvent.setup();
    for (let i = 0; i < 6; i++) {
      await user.click(boxes[i]!);
      await user.keyboard(String(i + 1));
    }
    expect(onComplete).toHaveBeenCalledWith("123456");
  });

  it("supports pasting the whole code", async () => {
    const onComplete = vi.fn();
    render(<Harness onComplete={onComplete} />);
    const boxes = screen.getAllByRole("textbox");
    const user = userEvent.setup();
    await user.click(boxes[0]!);
    await user.paste("654321");
    expect(onComplete).toHaveBeenCalledWith("654321");
    expect((boxes[5] as HTMLInputElement).value).toBe("1");
  });

  it("moves focus back on backspace in an empty box", async () => {
    render(<Harness />);
    const boxes = screen.getAllByRole("textbox") as HTMLInputElement[];
    const user = userEvent.setup();
    await user.click(boxes[0]!);
    await user.keyboard("1");
    expect(boxes[1]).toHaveFocus();
    await user.keyboard("{Backspace}");
    expect(boxes[0]).toHaveFocus();
  });
});
