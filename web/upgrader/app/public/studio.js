"use strict";

(() => {
  const maximumQueue = 32;
  let queue = [];
  let draining = false;
  let blockedRound;


  async function drain() {
    if (draining) return;
    draining = true;
    try {
      while (queue.length) {
        const input = queue.shift();
        const round = window.upgradeLab.creatorRound();
        if (!round || round.id !== input.roundId || round.sponsored) continue;
        let accepted = false;
        try {
          accepted = await window.upgradeLab.submitInput(input.roundId, input.key);
        } catch {

        }
        if (!accepted) queue = queue.filter((next) => next.roundId !== input.roundId);
      }
    } finally {
      draining = false;
    }
  }

  window.addEventListener("keydown", (event) => {
    if (!event.isTrusted || event.repeat || event.ctrlKey || event.altKey || event.metaKey
      || !/^Key[A-Z]$/.test(event.code)) return;
    const round = window.upgradeLab.creatorRound();
    if (!round || round.sponsored || blockedRound === round.id) return;
    queue = queue.filter((input) => input.roundId === round.id);
    if (queue.length >= maximumQueue) {
      blockedRound = round.id;
      queue = [];
      return;
    }
    queue.push({ roundId: round.id, key: event.code });
    drain();
  });
})();
