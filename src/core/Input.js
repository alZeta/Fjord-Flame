(function attachInput(namespace) {
  const MAX_MOUSE_DELTA = 180;

  class Input {
    constructor(domElement) {
      this.domElement = domElement;
      this.keys = new Set();
      this.pressedBuffer = new Set();
      this.pointerLocked = false;
      this.dragging = false;
      this.enabled = true;
      this.pointerLockAllowed = true;
      this.lookDelta = { x: 0, y: 0 };

      this.handleKeyDown = (event) => {
        if (!this.enabled) {
          return;
        }
        const tag = event.target && event.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
          return;
        }
        if (
          this.pointerLockAllowed &&
          (event.code === "Space" ||
            event.code === "ArrowUp" ||
            event.code === "ArrowDown" ||
            event.code === "ArrowLeft" ||
            event.code === "ArrowRight")
        ) {
          event.preventDefault();
        }
        if (!this.keys.has(event.code)) {
          this.pressedBuffer.add(event.code);
        }
        this.keys.add(event.code);
      };

      this.handleKeyUp = (event) => {
        this.keys.delete(event.code);
      };

      this.handleMouseMove = (event) => {
        if (!this.enabled || !this.pointerLockAllowed) {
          return;
        }
        if (!this.pointerLocked && !this.dragging) {
          return;
        }

        const mx = event.movementX || 0;
        const my = event.movementY || 0;
        if (Math.abs(mx) > MAX_MOUSE_DELTA || Math.abs(my) > MAX_MOUSE_DELTA) {
          return;
        }

        this.lookDelta.x += mx;
        this.lookDelta.y += my;
      };

      this.handleMouseDown = (event) => {
        if (!this.enabled || !this.pointerLockAllowed) {
          return;
        }
        if (event.button === 0 && event.target === this.domElement) {
          this.dragging = true;
        }
      };

      this.handleMouseUp = () => {
        this.dragging = false;
      };

      this.handleClick = (event) => {
        if (!this.enabled || !this.pointerLockAllowed) {
          return;
        }
        if (event.target !== this.domElement) {
          return;
        }
        if (!this.pointerLocked && this.domElement && this.domElement.requestPointerLock) {
          try {
            const result = this.domElement.requestPointerLock();
            if (result && typeof result.catch === "function") {
              result.catch(() => {});
            }
          } catch (_) {
            // Ignore pointer lock rejection when gesture is not valid.
          }
        }
      };

      this.handlePointerLockChange = () => {
        this.pointerLocked = document.pointerLockElement === this.domElement;
        if (this.pointerLocked) {
          this.dragging = false;
        }
        this.clearLookDelta();
      };

      this.handleWindowBlur = () => {
        this.clearKeys();
      };

      this.handleVisibilityChange = () => {
        if (document.hidden) {
          this.clearKeys();
        }
      };

      if (this.domElement) {
        this.domElement.addEventListener("click", this.handleClick);
        this.domElement.addEventListener("mousedown", this.handleMouseDown);
      }
      window.addEventListener("mouseup", this.handleMouseUp);
      window.addEventListener("keydown", this.handleKeyDown);
      window.addEventListener("keyup", this.handleKeyUp);
      window.addEventListener("mousemove", this.handleMouseMove);
      window.addEventListener("blur", this.handleWindowBlur);
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
      document.addEventListener("pointerlockchange", this.handlePointerLockChange);
    }

    isDown(code) {
      if (!this.enabled) {
        return false;
      }
      return this.keys.has(code);
    }

    consumePress(code) {
      if (!this.enabled) {
        return false;
      }
      if (this.pressedBuffer.has(code)) {
        this.pressedBuffer.delete(code);
        return true;
      }
      return false;
    }

    clearPressedBuffer() {
      this.pressedBuffer.clear();
    }

    consumeLookDelta() {
      const delta = { x: this.lookDelta.x, y: this.lookDelta.y };
      this.lookDelta.x = 0;
      this.lookDelta.y = 0;
      return delta;
    }

    clearLookDelta() {
      this.lookDelta.x = 0;
      this.lookDelta.y = 0;
    }

    setPointerLockAllowed(allowed) {
      this.pointerLockAllowed = Boolean(allowed);
      if (!this.pointerLockAllowed) {
        this.dragging = false;
        this.clearLookDelta();
        if (document.pointerLockElement === this.domElement && document.exitPointerLock) {
          try {
            document.exitPointerLock();
          } catch (_) {
            // Ignore exitPointerLock errors.
          }
        }
      }
    }

    setPointerLockEnabled(allowed) {
      this.setPointerLockAllowed(allowed);
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      if (!this.enabled) {
        this.clearKeys();
      }
    }

    clearKeys() {
      this.keys.clear();
      this.pressedBuffer.clear();
      this.dragging = false;
      this.clearLookDelta();
    }

    dispose() {
      if (this.domElement) {
        this.domElement.removeEventListener("click", this.handleClick);
        this.domElement.removeEventListener("mousedown", this.handleMouseDown);
      }
      window.removeEventListener("mouseup", this.handleMouseUp);
      window.removeEventListener("keydown", this.handleKeyDown);
      window.removeEventListener("keyup", this.handleKeyUp);
      window.removeEventListener("mousemove", this.handleMouseMove);
      window.removeEventListener("blur", this.handleWindowBlur);
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
      document.removeEventListener("pointerlockchange", this.handlePointerLockChange);
      this.clearKeys();
    }
  }

  namespace.Input = Input;
})(window.VikingGame = window.VikingGame || {});
