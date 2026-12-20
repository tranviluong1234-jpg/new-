type BackHandler = () => boolean;

const modalBackStack: Array<{ id: string; close: BackHandler }> = [];

export function registerBackModalHandler(id: string, close: BackHandler): () => void {
  const idx = modalBackStack.findIndex((item) => item.id === id);
  if (idx >= 0) {
    modalBackStack.splice(idx, 1);
  }
  modalBackStack.push({ id, close });

  return () => {
    const removeIdx = modalBackStack.findIndex((item) => item.id === id);
    if (removeIdx >= 0) {
      modalBackStack.splice(removeIdx, 1);
    }
  };
}

export function hasOpenBackModal(): boolean {
  return modalBackStack.length > 0;
}

export function tryHandleTopModalBack(): boolean {
  while (modalBackStack.length > 0) {
    const top = modalBackStack[modalBackStack.length - 1];
    let handled = false;
    try {
      handled = top.close();
    } catch {
      // A failed modal cleanup must never trap Android Back or block app exit.
      handled = false;
    }
    if (handled) return true;

    // A callback may already unregister/reorder itself. Remove only the same
    // handler instead of blindly popping another modal from the stack.
    const currentIndex = modalBackStack.findIndex((item) => item.id === top.id);
    if (currentIndex >= 0) modalBackStack.splice(currentIndex, 1);
  }
  return false;
}
