// Reusable interactive quiz & interview self-test helpers for ESmash lessons
(function () {
  function initReveals() {
    document.querySelectorAll("[data-reveal-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-reveal-target");
        const panel = document.getElementById(id);
        if (!panel) return;
        const open = panel.classList.toggle("open");
        btn.textContent = open
          ? btn.getAttribute("data-hide-label") || "Hide Sample Answer"
          : btn.getAttribute("data-show-label") || "Show Sample Interview Answer";
      });
    });
  }

  function initQuizzes() {
    const cards = Array.from(document.querySelectorAll(".quiz-card"));
    if (cards.length === 0) return;

    const scoreEl = document.getElementById("quiz-score");
    let answered = 0;
    let correctCount = 0;

    function updateScore() {
      if (!scoreEl) return;
      scoreEl.textContent = `Retrieval Check: ${correctCount} / ${cards.length} correct (${answered} answered)`;
    }

    cards.forEach((card) => {
      const correctIdx = Number(card.getAttribute("data-answer"));
      const explain = card.getAttribute("data-explain") || "";
      const feedbackEl = card.querySelector(".quiz-feedback");
      const buttons = Array.from(card.querySelectorAll(".quiz-option"));

      buttons.forEach((btn, idx) => {
        btn.addEventListener("click", () => {
          if (card.getAttribute("data-done") === "1") return;
          card.setAttribute("data-done", "1");
          answered += 1;

          buttons.forEach((b, bIdx) => {
            b.disabled = true;
            if (bIdx === correctIdx) {
              b.classList.add("correct");
            }
          });

          if (idx === correctIdx) {
            correctCount += 1;
            if (feedbackEl) {
              feedbackEl.textContent = `Spot on! ${explain}`;
              feedbackEl.classList.add("show");
            }
          } else {
            btn.classList.add("wrong");
            if (feedbackEl) {
              feedbackEl.textContent = `Not quite — see green choice. ${explain}`;
              feedbackEl.classList.add("show");
            }
          }

          updateScore();
        });
      });
    });

    updateScore();
  }

  document.addEventListener("DOMContentLoaded", () => {
    initReveals();
    initQuizzes();
  });
})();
