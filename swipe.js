// Talk-IT – swipe gesture for the flashcard.
// Lets the user drag the card left or right with a finger or the primary mouse button.
// Far enough → the card flies off screen; not far enough → it snaps back.
// Works with touch (iPhone) and mouse (desktop) via "pointer" events.

const SWIPE_THRESHOLD = 90;  // pixels the card must be dragged to count as a swipe
const FLY_DURATION = 250;    // milliseconds; must match the transition in style.css

function prefersReducedMotion() {
  return Boolean(
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// card:              the element to make swipeable
// options.canSwipe:  function → true when swiping is allowed (after revealing)
// options.onSwipe:   function("left" | "right", grade), called after the card has flown out
//                    (grade is set when a rating button started the flight, else undefined)
// Returns { fly, reset, cancel } so buttons, keyboard, Undo and Quit stay race-free.
function makeSwipeable(card, options) {
  let activePointerId = null;  // tracks the single active pointer (ignores multi-touch)
  let startX = null;           // finger position when the drag started (null = not dragging)
  let dx = 0;                  // how far the card has been dragged so far
  let busy = false;            // true while the fly-out animation runs
  let flyTimer = null;
  let resetFrame = 0;

  // Move and tilt the card; "--swipe" (-1 … 1) lets CSS fade in the stamps.
  function moveTo(x) {
    card.style.transform = "translateX(" + x + "px) rotate(" + x / 18 + "deg)";
    const strength = Math.max(-1, Math.min(1, x / SWIPE_THRESHOLD));
    card.style.setProperty("--swipe", strength);
  }

  card.addEventListener("pointerdown", (e) => {
    if (busy || activePointerId !== null || !options.canSwipe()) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;  // primary mouse button only
    activePointerId = e.pointerId;
    startX = e.clientX;
    dx = 0;
    try {
      card.setPointerCapture(e.pointerId);  // keep receiving moves even outside the card
    } catch (err) {
      // ignore if capture is unavailable
    }
    card.classList.add("dragging");  // disables the CSS transition while dragging
  });

  card.addEventListener("pointermove", (e) => {
    if (startX === null || e.pointerId !== activePointerId) return;
    dx = e.clientX - startX;
    moveTo(dx);
  });

  function endDrag(e) {
    if (startX === null || (e && e.pointerId !== activePointerId)) return;
    activePointerId = null;
    startX = null;
    card.classList.remove("dragging");
    if (Math.abs(dx) > SWIPE_THRESHOLD) {
      fly(dx > 0 ? "right" : "left");
    } else {
      moveTo(0);  // snap back to the middle
    }
  }
  card.addEventListener("pointerup", endDrag);
  card.addEventListener("pointercancel", endDrag);

  // Cancel any in-flight fly-out timer or scheduled reset frame without invoking onSwipe.
  function cancel() {
    if (flyTimer) {
      clearTimeout(flyTimer);
      flyTimer = null;
    }
    if (resetFrame) {
      cancelAnimationFrame(resetFrame);
      resetFrame = 0;
    }
    busy = false;
    activePointerId = null;
    startX = null;
    dx = 0;
    card.classList.remove("dragging");
  }

  // Animate the card off screen, then report the direction.
  function fly(direction, grade) {
    if (busy) return;
    busy = true;
    const duration = prefersReducedMotion() ? 0 : FLY_DURATION;
    if (duration === 0) {
      moveTo(0);
      busy = false;
      options.onSwipe(direction, grade);
      return;
    }
    const sign = direction === "right" ? 1 : -1;
    moveTo(sign * window.innerWidth * 1.2);
    flyTimer = setTimeout(() => {
      flyTimer = null;
      busy = false;
      options.onSwipe(direction, grade);
    }, duration);
  }

  // Put the card back in the middle instantly without forced synchronous reflows,
  // then re-enable transitions and play the "enter" pop on the next frame.
  function reset(onReady) {
    cancel();
    card.classList.add("dragging");
    card.classList.remove("enter");
    moveTo(0);
    resetFrame = requestAnimationFrame(() => {
      resetFrame = requestAnimationFrame(() => {
        resetFrame = 0;
        card.classList.remove("dragging");
        if (typeof onReady === "function") onReady();
        if (!prefersReducedMotion()) card.classList.add("enter");
      });
    });
  }

  return { fly, reset, cancel };
}
