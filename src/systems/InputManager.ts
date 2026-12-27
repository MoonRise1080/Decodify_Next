/**
 * One global input abstraction: keyboard today, touch (and whatever you add)
 * behind the same four intents.
 *
 * Game code never asks "is Space down?" — it asks for the *intent*:
 * `input.left`, `input.right`, `input.jumpHeld`, `input.consumeJump()`.
 */

const LEFT_KEYS = ['ArrowLeft'];
const RIGHT_KEYS = ['ArrowRight'];
const DOWN_KEYS = ['ArrowDown'];
const JUMP_KEYS = ['KeyW', 'ArrowUp', 'KeyZ'];
/** A new press of one of these cancels an attack (see Hero.updateMoveCancel). */
const MOVE_KEYS = new Set([...LEFT_KEYS, ...RIGHT_KEYS, ...JUMP_KEYS]);
const DASH_KEYS = [...DOWN_KEYS, 'ShiftLeft', 'ShiftRight', 'KeyK'];
/** Interact: enter portals (later: talk, shop). */
const INTERACT_KEYS = ['KeyF'];

/**
 * Attack combo keys. Space starts a quick attack; A, S and D chain into
 * combos 1–3 in that order (see PLAYER_SPEC.combo in src/content/player.ts).
 */
export type ComboKey = 'space' | 'a' | 's' | 'd';
const COMBO_KEYS: Record<string, ComboKey> = {
  Space: 'space',
  KeyA: 'a',
  KeyS: 's',
  KeyD: 'd',
};

const CAPTURED = new Set([
  ...LEFT_KEYS,
  ...RIGHT_KEYS,
  ...DASH_KEYS,
  ...JUMP_KEYS,
  ...INTERACT_KEYS,
  ...Object.keys(COMBO_KEYS),
]);

class InputManager {
  private held = new Set<string>();
  private jumpQueued = false;
  private interactQueued = false;
  private moveQueued = false;
  private dashQueued = false;
  private comboQueue: ComboKey[] = [];
  private touch = { left: false, right: false, jump: false };

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (CAPTURED.has(event.code)) {
      event.preventDefault();
      if (event.repeat) return;
      this.held.add(event.code);
      if (JUMP_KEYS.includes(event.code)) this.jumpQueued = true;
      if (INTERACT_KEYS.includes(event.code)) this.interactQueued = true;
      if (MOVE_KEYS.has(event.code)) this.moveQueued = true;
      if (DASH_KEYS.includes(event.code)) this.dashQueued = true;
      const combo = COMBO_KEYS[event.code];
      if (combo) this.comboQueue.push(combo);
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (CAPTURED.has(event.code)) {
      event.preventDefault();
      this.held.delete(event.code);
    }
  };

  private onBlur = (): void => {
    this.held.clear();
    this.touch.left = this.touch.right = this.touch.jump = false;
  };

  get left(): boolean {
    return this.touch.left || LEFT_KEYS.some((k) => this.held.has(k));
  }

  get right(): boolean {
    return this.touch.right || RIGHT_KEYS.some((k) => this.held.has(k));
  }

  get down(): boolean {
    return DOWN_KEYS.some((k) => this.held.has(k));
  }

  /** True while a jump button is held — used for variable jump height. */
  get jumpHeld(): boolean {
    return this.touch.jump || JUMP_KEYS.some((k) => this.held.has(k));
  }

  /**
   * Returns true exactly once per jump press. The player calls this every
   * frame; the result feeds the jump buffer.
   */
  consumeJump(): boolean {
    if (!this.jumpQueued) return false;
    this.jumpQueued = false;
    return true;
  }

  /** Returns true exactly once per interact press (F). */
  consumeInteract(): boolean {
    if (!this.interactQueued) return false;
    this.interactQueued = false;
    return true;
  }

  /** Returns true once per new left, right or jump press; holding a key does not repeat it. */
  consumeMovePress(): boolean {
    const pressed = this.moveQueued;
    this.moveQueued = false;
    return pressed;
  }

  /** Returns true once per dash press; holding the key does not repeat it. */
  consumeDash(): boolean {
    const pressed = this.dashQueued;
    this.dashQueued = false;
    return pressed;
  }

  /** Combo keys pressed since the previous call, in press order. */
  consumeCombo(): ComboKey[] {
    if (this.comboQueue.length === 0) return [];
    const keys = this.comboQueue;
    this.comboQueue = [];
    return keys;
  }

  /** Called by on-screen touch buttons. */
  setTouch(action: 'left' | 'right' | 'jump', down: boolean): void {
    if (down && !this.touch[action]) this.moveQueued = true;
    this.touch[action] = down;
    if (action === 'jump' && down) this.jumpQueued = true;
  }

  /** Drop transient state between levels so a held key does not leak. */
  clearTransient(): void {
    this.jumpQueued = false;
    this.interactQueued = false;
    this.moveQueued = false;
    this.dashQueued = false;
    this.comboQueue = [];
  }

  destroy(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}

export const input = new InputManager();
