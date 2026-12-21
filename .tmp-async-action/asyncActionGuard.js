/**
 * Bound a user-triggered asynchronous action so a stalled native bridge or
 * network request cannot keep its UI busy state locked forever.
 * The underlying operation may finish later, but its result is safely consumed
 * by Promise.race and cannot create an unhandled rejection.
 */
export function withActionTimeout(task, timeoutMs = 12000, actionLabel = 'Thao tác') {
    let action;
    try {
        action = Promise.resolve(typeof task === 'function' ? task() : task);
    }
    catch (error) {
        return Promise.reject(error);
    }
    let timer = null;
    const timeout = new Promise((_resolve, reject) => {
        timer = setTimeout(() => {
            reject(new Error(`${actionLabel} quá thời gian ${Math.max(1, Math.round(timeoutMs / 1000))} giây.`));
        }, Math.max(1, timeoutMs));
    });
    return Promise.race([action, timeout]).finally(() => {
        if (timer !== null)
            clearTimeout(timer);
    });
}
