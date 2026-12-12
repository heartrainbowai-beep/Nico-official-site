(() => {
  const root = document.getElementById("kohaku-vote-app");
  const byId = (id) => root.querySelector(`#kohaku-${id}`);
  const { maxPerTeam, teams } = kohakuBallot;
  const teamKeys = Object.keys(teams);
  const form = byId("ballot");
  const search = byId("search");
  const options = byId("options");
  const send = byId("send");
  const notice = byId("notice");
  const feedback = byId("feedback");
  const tabButtons = Array.from(root.querySelectorAll("[data-team]"));
  const isPreview = root.hasAttribute("data-vote-preview") || location.protocol === "file:";
  const selected = { red: new Set(), white: new Set() };
  const songs = Object.fromEntries(teamKeys.map((key) => [key, teams[key].groups.flatMap(([group, items]) => items.map(([id, title, versions]) => ({ group, id, title, versions })))]));
  let activeTeam = "red";
  let canVote = isPreview;
  let sending = false;
  let hasBallot = false;
  let round = "preview";
  let receipt = "";
  const receiptStorage = "esora-kohaku-2026-ballot";
  const receiptPattern = /^[a-f0-9-]{36}\.[a-f0-9]{64}$/;

  const clean = (text) => text.normalize("NFKC").toLowerCase().replace(/[\s・~]/g, "");
  const dateText = (value) => new Intl.DateTimeFormat("ja-JP", {
    month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tokyo",
  }).format(new Date(value));
  const node = (tag, name, value) => {
    const el = document.createElement(tag);
    if (name) el.className = name;
    if (value) el.textContent = value;
    return el;
  };

  function showSelection() {
    const list = byId("selected-list");
    const total = selected.red.size + selected.white.size;
    const atLimit = selected[activeTeam].size >= maxPerTeam;
    for (const key of teamKeys) root.querySelector(`[data-count="${key}"]`).textContent = `${selected[key].size} / ${maxPerTeam}`;
    for (const input of options.querySelectorAll("input")) {
      input.disabled = !canVote || sending || (atLimit && !input.checked);
    }
    send.disabled = !canVote || sending || !total;
    send.textContent = sending ? "送信中…" : isPreview ? "投票を試す" : hasBallot ? "投票内容を更新" : "投票する";
    byId("selected").hidden = total === 0;
    byId("selected-total").textContent = `（${total}曲）`;
    list.replaceChildren(...teamKeys.flatMap((key) => songs[key]
      .filter(({ id }) => selected[key].has(id))
      .map(({ title }) => node("li", "", `${teams[key].name}：${title}`))));
  }

  function renderSongs() {
    const query = clean(search.value);
    const team = teams[activeTeam];
    const filtered = songs[activeTeam].filter((song) => clean(`${team.series} ${song.group} ${song.title} ${song.versions || ""}`).includes(query));
    byId("list-heading").textContent = `${team.name}${team.series}の曲`;
    const children = [];
    let currentGroup = "";
    for (const song of filtered) {
      if (song.group !== currentGroup) {
        children.push(node("div", "kohaku-group", song.group));
        currentGroup = song.group;
      }
      const line = node("label", "kohaku-option");
      const checkbox = node("input");
      checkbox.type = "checkbox";
      checkbox.value = song.id;
      checkbox.checked = selected[activeTeam].has(song.id);
      const text = node("span");
      text.append(node("strong", "", song.title));
      if (song.versions) text.append(node("small", "", song.versions));
      line.append(checkbox, text);
      children.push(line);
    }
    if (!children.length) children.push(node("p", "kohaku-empty", "該当する曲はありません。"));
    options.replaceChildren(...children);
    byId("match-count").textContent = `全${filtered.length}曲`;
    showSelection();
  }

  async function votingStatus() {
    const response = await fetch("api/kohaku-vote", {
      credentials: "same-origin", headers: receipt ? { "x-kohaku-receipt": receipt } : {},
    });
    if (!response.ok) throw new Error("Voting status unavailable");
    return response.json();
  }

  function saveReceipt(nextReceipt) {
    if (!receiptPattern.test(nextReceipt || "")) return;
    receipt = nextReceipt;
    try { localStorage.setItem(receiptStorage, receipt); } catch { /* Keep the receipt in this page when storage is blocked. */ }
  }

  function submitSelection() {
    const headers = { "content-type": "application/json", "x-kohaku-round": round };
    if (receipt) headers["x-kohaku-receipt"] = receipt;
    return fetch("api/kohaku-vote", {
      method: "POST", credentials: "same-origin", headers,
      body: JSON.stringify({ red: [...selected.red], white: [...selected.white] }),
    });
  }

  options.addEventListener("change", (event) => {
    const checkbox = event.target;
    if (checkbox.type !== "checkbox" || !canVote || sending) return;
    const set = selected[activeTeam];
    if (!checkbox.checked) set.delete(checkbox.value);
    else if (set.size < maxPerTeam) set.add(checkbox.value);
    else checkbox.checked = false;
    feedback.textContent = set.size === maxPerTeam ? `${teams[activeTeam].name}は${maxPerTeam}曲選びました。` : "";
    showSelection();
  });

  for (const button of tabButtons) button.addEventListener("click", () => {
    if (button.dataset.team === activeTeam) return;
    activeTeam = button.dataset.team;
    root.dataset.activeTeam = activeTeam;
    for (const tab of tabButtons) tab.setAttribute("aria-pressed", String(tab === button));
    search.value = "";
    feedback.textContent = "";
    renderSongs();
    if (form.getBoundingClientRect().top < 0) form.scrollIntoView({ block: "start" });
  });
  search.addEventListener("input", renderSongs);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    if (isPreview) {
      feedback.textContent = "選んだ曲を確認できます。見本なので、票は送信していません。";
      byId("selected").open = true;
      return;
    }
    sending = true;
    feedback.textContent = "";
    showSelection();
    try {
      let response = await submitSelection();
      if (response.status === 428) {
        const status = await votingStatus();
        if (status.phase === "open" && status.round === round && receiptPattern.test(status.ballotReceipt || "")) {
          saveReceipt(status.ballotReceipt);
          response = await submitSelection();
        }
      }
      if (response.status === 409) {
        canVote = false;
        feedback.textContent = "受付状況が変わりました。票は送信していません。ページを開き直してください。";
      } else if (response.status === 428) {
        feedback.textContent = "投票の受付を確認できませんでした。ページを開き直してお試しください。";
      } else if (!response.ok) {
        throw new Error("Vote not accepted");
      } else {
        const confirmation = await response.json();
        if (confirmation?.accepted !== true) throw new Error("Missing vote confirmation");
        hasBallot = true;
        feedback.textContent = "投票を受け付けました。ありがとう！受付終了まで変更できます。";
        byId("selected").open = true;
      }
    } catch {
      feedback.textContent = "送信結果を確認できませんでした。通信を確認して、もう一度お試しください。";
    } finally {
      sending = false;
      showSelection();
    }
  });

  renderSongs();
  if (isPreview) {
    notice.textContent = "未公開の見本です。ここで選んだ曲は本番の票には入りません。";
    return;
  }
  try {
    const saved = localStorage.getItem(receiptStorage);
    if (receiptPattern.test(saved || "")) receipt = saved;
  } catch { /* This browser may block persistent storage. */ }
  votingStatus().then((status) => {
    round = status.round || "preview";
    saveReceipt(status.ballotReceipt);
    canVote = status.phase === "open";
    if (status.vote) {
      let removedSelection = false;
      for (const key of teamKeys) {
        const available = new Set(songs[key].map(({ id }) => id));
        const previous = status.vote[key];
        selected[key] = new Set(previous.filter((id) => available.has(id)));
        removedSelection ||= selected[key].size < previous.length;
      }
      hasBallot = true;
      if (canVote && removedSelection) {
        feedback.textContent = "一部の曲が投票候補から外れました。他の曲への票はそのままです。別の曲を選んで投票内容を更新できます。";
      }
    }
    notice.textContent = canVote ? `受付は${dateText(status.endAt)}まで（日本時間）。同じブラウザで投票し直すと前の票が更新されます。`
      : status.phase === "upcoming" ? `受付開始は${dateText(status.startAt)}です（日本時間）。`
      : status.phase === "closed" ? "投票の受付は終了しました。"
      : "投票は準備中です。";
    if (round === "trial") notice.textContent = `テスト投票：ここでの票は本番に入りません。${notice.textContent}`;
    renderSongs();
  }).catch(() => { notice.textContent = "現在、投票の受付状況を確認できません。"; });
})();
