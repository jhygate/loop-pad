import type { UserPadEvent } from "@/pad/pad-state-machine.js";
import { HOLD_TO_DELETE_TIME } from "@/pad/pad-constants.js";

export class PadUserInputHandler {
  private holdTimerId = -1;
  private holdStartTimeMs: number | null = null;
  private holdFired = false;

  constructor(
    element: HTMLElement,
    private readonly onGesture: (gesture: UserPadEvent) => void,
    private readonly onChange: () => void,
  ) {
    element.addEventListener("pointerdown", () => this.onPointerDown());
    element.addEventListener("pointerup", () => this.onPointerUp());
    element.addEventListener("pointercancel", () => this.cancelHold());
  }

  public get holdStartTime(): number | null {
    return this.holdStartTimeMs;
  }

  private onPointerDown() {
    this.holdStartTimeMs = performance.now();
    this.holdFired = false;
    this.onChange();

    this.holdTimerId = setTimeout(() => {
      this.holdFired = true;
      this.onGesture("held");
    }, HOLD_TO_DELETE_TIME);
  }

  private onPointerUp() {
    this.cancelHold();
    if (this.holdFired) return;

    this.onGesture("press");
  }

  private cancelHold() {
    this.holdStartTimeMs = null;
    clearTimeout(this.holdTimerId);
    this.onChange();
  }
}
