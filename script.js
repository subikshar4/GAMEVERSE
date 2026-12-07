(() => {
  "use strict";

  const STORE_KEY = "gameverse-data-v1";
  const DEFAULTS = {
    profile: { username: "Player One", avatar: "👾" },
    settings: { sound: true, tips: true, difficulty: "normal" },
    stats: { points: 0, played: 0, best: 0 },
    games: {},
    recent: []
  };
  const GAME_LIST = [
    { id: "rps", name: "Neon Showdown", category: "Action", icon: "✊", short: "Rock Paper Scissors", description: "Outsmart the AI in this classic quick-fire duel.", difficulty: "Easy", time: "2 min" },
    { id: "racing", name: "Neon Rush", category: "Racing", icon: "🏎️", short: "Lane Runner", description: "Dodge traffic and push your reflexes to the limit.", difficulty: "Medium", time: "Endless" },
    { id: "runner", name: "Pulse Runner", category: "Running", icon: "🏃", short: "Endless Runner", description: "Leap over neon barriers and see how far you can run.", difficulty: "Medium", time: "Endless" },
    { id: "guess", name: "Cipher 42", category: "Puzzle", icon: "🔢", short: "Number Guess", description: "Crack the secret number in as few tries as you can.", difficulty: "Easy", time: "3 min" },
    { id: "brain", name: "Brain Test", category: "Puzzle", icon: "🧠", short: "Brain Test", description: "Five original logic challenges. How many can you solve?", difficulty: "Medium", time: "3 min" },
    { id: "snake", name: "Cyber Snake", category: "Arcade", icon: "🐍", short: "Snake", description: "Collect energy, grow longer, and don't hit yourself.", difficulty: "Medium", time: "Endless" }
  ];
  const BRAIN_QUESTIONS = [
    { prompt: "You pass the runner in second place. What place are you in now?", choices: ["First", "Second", "Third", "It depends"], answer: 1, explain: "You take the place of the runner you passed: second." },
    { prompt: "What number comes next? 3, 6, 12, 24, …", choices: ["36", "42", "48", "54"], answer: 2, explain: "Each number doubles, so 24 × 2 = 48." },
    { prompt: "A cube is painted on every side, then cut into 27 equal cubes. How many small cubes have paint on exactly two sides?", choices: ["6", "8", "12", "16"], answer: 2, explain: "The 12 cubes along the edges (not corners) each have two painted faces." },
    { prompt: "A clock takes 5 seconds to strike 6 times. How long does it take to strike 12 times?", choices: ["10 seconds", "11 seconds", "12 seconds", "15 seconds"], answer: 1, explain: "Six strikes have five gaps. Eleven strikes have eleven gaps, each one second." },
    { prompt: "A box has 4 red and 4 blue socks mixed together. In the dark, what is the fewest you must pick to guarantee a matching pair?", choices: ["2", "3", "4", "5"], answer: 1, explain: "With two colors, three picks guarantee at least two of one color." }
  ];
  const AVATARS = ["👾", "🦊", "🐼", "🐸", "🐱", "🤖", "🐲", "🦄", "👽", "🐙"];
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  function loadData() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
      return {
        ...DEFAULTS,
        ...saved,
        profile: { ...DEFAULTS.profile, ...(saved.profile || {}) },
        settings: { ...DEFAULTS.settings, ...(saved.settings || {}) },
        stats: { ...DEFAULTS.stats, ...(saved.stats || {}) },
        games: saved.games || {},
        recent: Array.isArray(saved.recent) ? saved.recent : []
      };
    } catch (error) {
      console.error("Could not read saved GAMEVERSE data.", error);
      return structuredClone(DEFAULTS);
    }
  }
  let data = loadData();
  let currentPage = "home";
  let activeFilter = "All games";
  let searchTerm = "";
  let activeGame = null;
  let gameState = null;
  let audioContext = null;
  let soundMuted = !data.settings.sound;

  function persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch (error) {
      console.error("Could not save GAMEVERSE data.", error);
      toast("Your browser couldn't save progress. Check storage permissions.");
    }
  }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  }
  function formatNumber(value) { return Number(value || 0).toLocaleString(); }
  function toast(message) {
    const node = document.createElement("div");
    node.className = "toast";
    node.textContent = message;
    $("#toast-region").append(node);
    setTimeout(() => node.remove(), 3000);
  }
  function playSound(freq = 520, duration = .08) {
    if (soundMuted || !data.settings.sound) return;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = freq;
      gain.gain.setValueAtTime(.055, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + duration);
    } catch (error) {
      console.warn("Sound playback is unavailable.", error);
    }
  }
  function updateChrome() {
    $("#header-name").textContent = data.profile.username;
    $("#header-avatar").textContent = data.profile.avatar;
    $("#sidebar-points").textContent = formatNumber(data.stats.points);
    $("#sidebar-played").textContent = formatNumber(data.stats.played);
    $("#quick-sound").classList.toggle("is-muted", soundMuted);
    $("#quick-sound").setAttribute("aria-label", soundMuted ? "Turn sound on" : "Turn sound off");
  }
  function setPage(page, options = {}) {
    stopGame();
    currentPage = page;
    $$(".nav-link").forEach(button => button.classList.toggle("active", button.dataset.page === page));
    const labels = { home: "Home", games: "Games", leaderboard: "Leaderboard", profile: "My profile", settings: "Settings" };
    $("#page-title").textContent = labels[page] || "Games";
    $("#sidebar").classList.remove("open");
    if (page === "home") renderHome();
    else if (page === "games") renderLibrary();
    else if (page === "leaderboard") renderLeaderboard();
    else if (page === "profile") renderProfile();
    else if (page === "settings") renderSettings();
    else renderHome();
    if (!options.keepScroll) window.scrollTo({ top: 0, behavior: "smooth" });
    updateChrome();
  }
  function cardMarkup(game, compact = false) {
    const best = data.games[game.id]?.best || 0;
    return `<article class="game-card">
      <div class="game-art ${game.category.toLowerCase()}"><span class="category-pill">${game.category}</span><span class="game-emoji">${game.icon}</span></div>
      <div class="game-info"><h3>${game.name}</h3><p>${game.description}</p>
        <div class="game-meta"><span>${game.difficulty} · ${game.time}${best ? ` · Best ${best}` : ""}</span><button class="play-link" data-play="${game.id}">${compact ? "Play again" : "Play now"} ↗</button></div>
      </div></article>`;
  }
  function renderHome() {
    const recent = data.recent.slice(0, 3);
    $("#view").innerHTML = `<section class="hero">
      <div class="hero-copy"><div class="hero-kicker">YOUR NEXT LEVEL STARTS HERE</div>
      <h1>Play beyond<br><span class="gradient-text">reality.</span></h1>
      <p>Jump into quick games, chase new high scores, and make this universe yours.</p>
      <button class="btn" data-page="games">Explore games <span>↗</span></button></div>
      <div class="hero-art" aria-hidden="true"><div class="hero-planet"></div><span class="hero-star s1">✦</span><span class="hero-star s2">✧</span><span class="hero-star s3">✦</span></div>
    </section>
    <section class="stats-grid">
      <div class="stat-card"><span class="stat-icon">✦</span><span><b>${formatNumber(data.stats.points)}</b><small>Total points</small></span></div>
      <div class="stat-card"><span class="stat-icon cyan">▦</span><span><b>${formatNumber(data.stats.played)}</b><small>Games played</small></span></div>
      <div class="stat-card"><span class="stat-icon green">♛</span><span><b>${formatNumber(data.stats.best)}</b><small>Personal best</small></span></div>
      <div class="stat-card"><span class="stat-icon orange">⚡</span><span><b>${GAME_LIST.length}</b><small>Games ready</small></span></div>
    </section>
    <section><div class="section-head"><h2>Featured games</h2><button class="view-all" data-page="games">View all games ↗</button></div><div class="game-grid">${GAME_LIST.map(game => cardMarkup(game)).join("")}</div></section>
    <section class="home-lower">
      <div class="lower-panel"><div class="section-head"><h2>Recently played</h2><button class="view-all" data-page="games">Find a game ↗</button></div>
      ${recent.length ? `<div class="recent-list">${recent.map(item => `<div class="recent-row"><span class="recent-icon">${item.icon}</span><span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.when)}</small></span><span class="recent-score">+${formatNumber(item.score)}</span></div>`).join("")}</div>` : `<div class="empty-state">Your recent games will show up here. Pick a game and make your first move!</div>`}</div>
      <div class="lower-panel"><div class="section-head"><h2>Ready, ${escapeHtml(data.profile.username)}?</h2></div><p class="subheading" style="line-height:1.8">Six worlds. Endless retries. Your personal best is waiting to be beaten.</p><button class="btn secondary" style="margin-top:16px" data-page="leaderboard">See leaderboard <span>↗</span></button></div>
    </section>`;
  }
  function renderLibrary() {
    $("#view").innerHTML = `<div class="page-heading"><div><div class="eyebrow">PICK YOUR NEXT CHALLENGE</div><h1>Game library</h1><p class="subheading">Six ways to play. Which one’s yours?</p></div>
    <label class="search-box"><span>⌕</span><input id="game-search" type="search" placeholder="Search games..." value="${escapeHtml(searchTerm)}" aria-label="Search games"></label></div>
    <div class="filter-row">${["All games", "Action", "Racing", "Running", "Puzzle", "Arcade"].map(filter => `<button class="filter-chip ${filter === activeFilter ? "active" : ""}" data-filter="${filter}">${filter}</button>`).join("")}</div>
    <div class="library-tools"><span id="result-count"></span><span>Scores save automatically</span></div><div class="game-grid library-grid" id="library-grid"></div>`;
    $("#game-search").addEventListener("input", event => { searchTerm = event.target.value; drawLibraryCards(); });
    $$(".filter-chip").forEach(button => button.addEventListener("click", () => {
      activeFilter = button.dataset.filter;
      $$(".filter-chip").forEach(chip => chip.classList.toggle("active", chip === button));
      drawLibraryCards();
    }));
    drawLibraryCards();
  }
  function drawLibraryCards() {
    const games = GAME_LIST.filter(game => (activeFilter === "All games" || game.category === activeFilter) &&
      `${game.name} ${game.category} ${game.description}`.toLowerCase().includes(searchTerm.toLowerCase()));
    $("#result-count").textContent = `${games.length} ${games.length === 1 ? "game" : "games"} available`;
    $("#library-grid").innerHTML = games.length ? games.map(game => cardMarkup(game)).join("") : `<div class="no-results">No games match that search. Try another name or category.</div>`;
  }
  function leaderboardRows() {
    const own = { username: data.profile.username, avatar: data.profile.avatar, points: data.stats.points, isYou: true };
    const others = Array.isArray(data.players) ? data.players : [];
    return [own, ...others.filter(player => player.username.toLowerCase() !== own.username.toLowerCase())]
      .sort((a, b) => b.points - a.points).slice(0, 10);
  }
  function renderLeaderboard() {
    const players = leaderboardRows();
    const top = players[0];
    $("#view").innerHTML = `<div class="page-heading"><div><div class="eyebrow">THE ARENA</div><h1>Leaderboard</h1><p class="subheading">Every score tells a story. Keep climbing.</p></div><span class="score-badge">✦ ${players.length} ${players.length === 1 ? "player" : "players"} ranked</span></div>
    <div class="leaderboard-layout"><div class="panel"><table class="leader-table"><thead><tr><th>RANK</th><th>PLAYER</th><th>POINTS</th></tr></thead><tbody>${players.map((player, index) => `<tr><td><span class="rank ${index === 0 ? "gold" : index === 1 ? "silver" : index === 2 ? "bronze" : ""}">${index + 1}</span></td><td><span class="table-player"><span class="table-avatar">${escapeHtml(player.avatar)}</span>${escapeHtml(player.username)}${player.isYou ? '<span class="you-tag">YOU</span>' : ""}</span></td><td class="points">${formatNumber(player.points)}</td></tr>`).join("")}</tbody></table></div>
    <aside class="panel leader-highlight"><small>TOP PLAYER · ALL TIME</small><div class="highlight-avatar">${escapeHtml(top.avatar)}</div><h3>${escapeHtml(top.username)}</h3><p>${top.isYou ? "That’s you. Keep it up!" : "Leading the arena"}</p><div class="highlight-score">${formatNumber(top.points)} <small>PTS</small></div></aside></div>
    <p class="subheading" style="margin-top:15px">This leaderboard is stored on this device. Scores update whenever you play.</p>`;
  }
  function renderProfile() {
    $("#view").innerHTML = `<div class="page-heading"><div><div class="eyebrow">YOUR PLAYER CARD</div><h1>My profile</h1><p class="subheading">A little corner of the universe that’s all yours.</p></div></div>
    <div class="profile-layout"><section class="panel profile-card"><div class="profile-avatar">${escapeHtml(data.profile.avatar)}</div><h2>${escapeHtml(data.profile.username)}</h2><p>GAMEVERSE player · Level ${Math.max(1, Math.floor(data.stats.played / 5) + 1)}</p>
      <div class="profile-mini-stats"><div><b>${formatNumber(data.stats.points)}</b><span>Points</span></div><div><b>${formatNumber(data.stats.best)}</b><span>Best score</span></div><div><b>${formatNumber(data.stats.played)}</b><span>Played</span></div></div></section>
      <section class="panel form-panel"><h2>Customize your profile</h2><form id="profile-form"><div class="field"><label for="username">Gamer username</label><input id="username" name="username" maxlength="20" required value="${escapeHtml(data.profile.username)}" placeholder="Your gamer tag"></div>
      <div class="field"><label>Choose your avatar</label><div class="avatar-picker">${AVATARS.map(avatar => `<button type="button" class="avatar-choice ${avatar === data.profile.avatar ? "selected" : ""}" data-avatar="${avatar}" aria-label="Choose ${avatar}">${avatar}</button>`).join("")}</div></div>
      <button class="btn" type="submit">Save profile <span>✓</span></button></form></section></div>`;
    let chosenAvatar = data.profile.avatar;
    $$(".avatar-choice").forEach(button => button.addEventListener("click", () => {
      chosenAvatar = button.dataset.avatar;
      $$(".avatar-choice").forEach(choice => choice.classList.toggle("selected", choice === button));
      playSound(620);
    }));
    $("#profile-form").addEventListener("submit", event => {
      event.preventDefault();
      const name = $("#username").value.trim();
      if (!name) return toast("Enter a username before saving.");
      const previous = data.profile.username;
      data.profile = { username: name, avatar: chosenAvatar };
      if (Array.isArray(data.players)) data.players = data.players.filter(player => player.username !== previous);
      persist(); updateChrome(); renderProfile(); toast("Profile saved. Welcome, " + name + "!"); playSound(700);
    });
  }
  function renderSettings() {
    $("#view").innerHTML = `<div class="page-heading"><div><div class="eyebrow">MAKE IT YOURS</div><h1>Settings</h1><p class="subheading">Tune your GAMEVERSE experience.</p></div></div>
    <div class="settings-layout"><section class="panel"><h2 class="panel-title">Game preferences</h2>
      <div class="setting-row"><span><strong>Sound effects</strong><small>Play audio cues during games</small></span><button class="switch ${data.settings.sound ? "on" : ""}" data-setting="sound" aria-label="Toggle sound effects" aria-pressed="${data.settings.sound}"></button></div>
      <div class="setting-row"><span><strong>Gameplay tips</strong><small>Show helpful hints while playing</small></span><button class="switch ${data.settings.tips ? "on" : ""}" data-setting="tips" aria-label="Toggle gameplay tips" aria-pressed="${data.settings.tips}"></button></div>
      <div class="setting-row"><span><strong>Default difficulty</strong><small>Used when a game offers difficulty options</small></span><select id="difficulty" class="field-input" style="width:auto;padding:8px;border:1px solid var(--line);border-radius:7px;background:#0c0c18;color:white;font-size:10px"><option value="easy" ${data.settings.difficulty === "easy" ? "selected" : ""}>Chill</option><option value="normal" ${data.settings.difficulty === "normal" ? "selected" : ""}>Balanced</option><option value="hard" ${data.settings.difficulty === "hard" ? "selected" : ""}>Expert</option></select></div></section>
      <section class="panel"><h2 class="panel-title">Saved data</h2><p class="subheading" style="line-height:1.7;margin-bottom:19px">Your profile, scores, and settings are stored only in this browser.</p><div class="setting-row"><span><strong>Reset all game data</strong><small>This permanently clears your progress.</small></span><button class="btn danger" id="reset-data">Reset</button></div></section></div>`;
    $$("[data-setting]").forEach(button => button.addEventListener("click", () => {
      const key = button.dataset.setting;
      data.settings[key] = !data.settings[key];
      soundMuted = !data.settings.sound;
      persist(); renderSettings(); updateChrome();
      if (key === "sound" && data.settings.sound) playSound(700);
    }));
    $("#difficulty").addEventListener("change", event => { data.settings.difficulty = event.target.value; persist(); toast("Preferences saved."); });
    $("#reset-data").addEventListener("click", confirmReset);
  }
  function confirmReset() {
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    overlay.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="reset-title"><h2 id="reset-title">Reset your progress?</h2><p>This will permanently remove your username, scores, recent games, and saved preferences from this browser.</p><div class="modal-actions"><button class="btn secondary" id="cancel-reset">Keep my data</button><button class="btn danger" id="confirm-reset">Reset everything</button></div></div>`;
    document.body.append(overlay);
    $("#cancel-reset", overlay).addEventListener("click", () => overlay.remove());
    $("#confirm-reset", overlay).addEventListener("click", () => {
      localStorage.removeItem(STORE_KEY);
      data = structuredClone(DEFAULTS); soundMuted = false; overlay.remove(); persist(); updateChrome(); setPage("home");
      toast("Your GAMEVERSE data has been reset.");
    });
    overlay.addEventListener("click", event => { if (event.target === overlay) overlay.remove(); });
  }
  function saveScore(id, score, outcome = "") {
    score = Math.max(0, Math.floor(score));
    data.stats.played += 1;
    data.stats.points += score;
    data.stats.best = Math.max(data.stats.best, score);
    const previous = data.games[id] || { plays: 0, best: 0, score: 0 };
    data.games[id] = { plays: previous.plays + 1, best: Math.max(previous.best, score), score };
    const game = GAME_LIST.find(item => item.id === id);
    data.recent.unshift({ id, name: game.name, icon: game.icon, score, when: "Just now" });
    data.recent = data.recent.slice(0, 8);
    persist(); updateChrome();
    const bestDisplay = $(".game-best b");
    if (activeGame === id && bestDisplay) bestDisplay.textContent = formatNumber(data.games[id].best);
    if (currentPage === "home") renderHome();
    if (currentPage === "leaderboard") renderLeaderboard();
    if (currentPage === "profile") renderProfile();
    if (outcome) toast(`${outcome} +${score} points`);
  }
  function startGame(id) {
    if (!GAME_LIST.some(item => item.id === id)) return;
    stopGame();
    activeGame = id;
    currentPage = "game";
    gameState = {};
    const game = GAME_LIST.find(item => item.id === id);
    $("#page-title").textContent = game.name;
    $$(".nav-link").forEach(button => button.classList.remove("active"));
    renderGame(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function gameTemplate(game, stageClass, stageContent, instructions) {
    const best = data.games[game.id]?.best || 0;
    return `<div class="page-heading"><div><div class="eyebrow">${game.category.toUpperCase()} · MINI GAME</div><h1>${game.name}</h1><p class="subheading">${game.description}</p></div><button class="btn secondary" data-page="games">← All games</button></div>
    <div class="game-screen"><section class="game-stage ${stageClass}" id="game-stage"><div class="game-stage-head"><h2>${game.icon} ${game.short}</h2><span class="score-badge" id="live-score">Score: 0</span></div>${stageContent}</section>
    <aside class="game-sidebar"><div class="panel"><h3>How to play</h3><ul class="instruction-list">${instructions.map(line => `<li>${line}</li>`).join("")}</ul></div>${data.settings.tips ? `<div class="panel"><h3>Quick tip</h3><p class="subheading" style="line-height:1.7">${instructions[instructions.length - 1]}</p></div>` : ""}<div class="panel"><h3>Your best</h3><div class="game-best"><span>Personal record</span><b>${formatNumber(best)}</b></div></div></aside></div>`;
  }
  function renderGame(id) {
    const game = GAME_LIST.find(item => item.id === id);
    let markup;
    if (id === "rps") markup = gameTemplate(game, "", `<div class="rps-arena"><div class="rps-side"><small>YOU</small><div class="rps-emoji" id="rps-player">❔</div></div><span class="rps-vs">VS</span><div class="rps-side"><small>NEON BOT</small><div class="rps-emoji" id="rps-bot">❔</div></div></div><div class="choice-row"><button class="choice-button" data-choice="rock" aria-label="Rock">✊</button><button class="choice-button" data-choice="paper" aria-label="Paper">✋</button><button class="choice-button" data-choice="scissors" aria-label="Scissors">✌️</button></div><p class="game-status" id="game-status">Choose your move to start the showdown.</p><div class="game-controls"><button class="btn secondary" id="restart-game">Restart round</button></div>`, ["Choose rock, paper, or scissors to play a round.", "Beat the bot to earn 10 points.", "Ties earn 2 points. Restart at any time."]);
    if (id === "guess") markup = gameTemplate(game, "guess-stage", `<p class="game-status" id="game-status">I’m thinking of a number between 1 and 100. Can you find it?</p><div class="guess-form"><input id="guess-input" type="number" min="1" max="100" placeholder="1 – 100" aria-label="Your number guess"><button class="btn cyan" id="submit-guess">Guess</button></div><div class="guess-hints"><span>Attempts: <b id="guess-attempts">0</b> / <b id="guess-max">7</b></span><span>Range: 1—100</span></div><div class="guess-progress"><span id="guess-progress" style="width:0%"></span></div><div class="game-controls"><button class="btn secondary" id="restart-game">New number</button></div>`, ["Guess the secret number from 1 to 100.", "You have limited tries. Each guess gives you a clue.", "Solve it quickly for a higher score."]);
    if (id === "racing") markup = gameTemplate(game, "race-stage", `<div class="race-wrap" id="race-wrap"><div class="race-lane-mark"></div><div class="race-lane-mark right"></div><div class="race-lane-line"></div><div class="race-car" id="race-player">🚘</div></div><div class="race-hud"><span>Distance <b id="race-distance">0</b> m</span><span>Dodged <b id="race-dodged">0</b></span></div><p class="game-status" id="game-status">Dodge traffic. How far can you make it?</p><div class="game-controls"><button class="btn" id="start-race">Start race</button><button class="btn secondary" id="restart-game">Restart</button></div>`, ["Use ← → or A / D to switch lanes.", "Avoid the oncoming traffic as long as possible.", "Each car you dodge adds points."]);
    if (id === "runner") markup = gameTemplate(game, "runner-stage", `<canvas class="runner-canvas" id="runner-canvas" width="360" height="230" aria-label="Endless runner game"></canvas><div class="race-hud"><span>Distance <b id="runner-distance">0</b> m</span><span>Barriers cleared <b id="runner-cleared">0</b></span></div><p class="game-status" id="game-status">Jump over the barriers and keep your run alive.</p><div class="game-controls"><button class="btn" id="start-run">Start running</button><button class="btn cyan" id="jump-run">Jump&nbsp; ↑</button><button class="btn secondary" id="restart-game">Restart</button></div>`, ["Press Space, ↑, or tap Jump to leap.", "Time your jumps to clear each barrier.", "Your score grows with distance and every barrier cleared."]);
    if (id === "brain") markup = gameTemplate(game, "brain-stage", `<div class="brain-progress"><span id="brain-progress"></span></div><div class="brain-card"><span class="brain-count" id="brain-count">5 QUESTIONS</span><h3 id="brain-question">Ready to challenge your brain?</h3><div class="brain-options" id="brain-options"></div><p class="game-status" id="game-status">Five quick logic puzzles. Pick the best answer.</p></div><div class="game-controls"><button class="btn" id="start-brain">Start brain test</button><button class="btn secondary" id="restart-game">Restart test</button></div>`, ["Answer five original logic and pattern questions.", "Each correct answer earns 10 points.", "Read each question carefully—details matter."]);
    if (id === "snake") markup = gameTemplate(game, "snake-stage", `<div class="snake-wrap"><canvas class="snake-canvas" id="snake-canvas" width="330" height="264" aria-label="Snake game board"></canvas></div><div class="snake-touch" aria-label="Snake touch controls"><button class="up" data-dir="up" aria-label="Up">↑</button><button class="left" data-dir="left" aria-label="Left">←</button><button class="down" data-dir="down" aria-label="Down">↓</button><button class="right" data-dir="right" aria-label="Right">→</button></div><p class="game-status" id="game-status">Collect glowing dots. Don't hit the walls or yourself.</p><div class="game-controls"><button class="btn" id="start-snake">Start game</button><button class="btn secondary" id="restart-game">Restart</button></div>`, ["Use arrow keys or WASD to steer.", "On mobile, use the on-screen arrows or swipe.", "Collect energy dots; avoid walls and your tail."]);
    $("#view").innerHTML = markup;
    bindGame(id);
  }
  function bindGame(id) {
    if (id === "rps") {
      const choices = { rock: "✊", paper: "✋", scissors: "✌️" };
      let score = 0;
      $$("[data-choice]").forEach(button => button.addEventListener("click", () => {
        const player = button.dataset.choice;
        const keys = Object.keys(choices);
        const bot = keys[Math.floor(Math.random() * keys.length)];
        $("#rps-player").textContent = choices[player]; $("#rps-bot").textContent = choices[bot];
        let message = "Draw! Nice try."; let points = 2;
        if (player !== bot && ((player === "rock" && bot === "scissors") || (player === "paper" && bot === "rock") || (player === "scissors" && bot === "paper"))) { message = "You win this round!"; points = 10; }
        else if (player !== bot) { message = "The bot takes this round."; points = 0; }
        score += points; $("#live-score").textContent = `Score: ${score}`; $("#game-status").textContent = `${message} ${points ? `+${points} points.` : "Try again!"}`;
        playSound(points === 10 ? 780 : points ? 480 : 210);
        saveScore("rps", points, "");
      }));
      $("#restart-game").addEventListener("click", () => { score = 0; $("#live-score").textContent = "Score: 0"; $("#rps-player").textContent = "❔"; $("#rps-bot").textContent = "❔"; $("#game-status").textContent = "Choose your move to start the showdown."; });
    }
    if (id === "guess") setupGuess();
    if (id === "racing") setupRacing();
    if (id === "runner") setupRunner();
    if (id === "brain") setupBrain();
    if (id === "snake") setupSnake();
  }
  function setupGuess() {
    gameState.target = Math.floor(Math.random() * 100) + 1;
    gameState.attempts = 0; gameState.finished = false;
    gameState.maxAttempts = data.settings.difficulty === "easy" ? 10 : data.settings.difficulty === "hard" ? 5 : 7;
    $("#guess-max").textContent = gameState.maxAttempts;
    const guess = () => {
      if (gameState.finished) return;
      const input = $("#guess-input");
      const value = Number(input.value);
      if (!Number.isInteger(value) || value < 1 || value > 100) { $("#game-status").textContent = "Enter a whole number between 1 and 100."; input.focus(); return; }
      gameState.attempts++; $("#guess-attempts").textContent = gameState.attempts;
      $("#guess-progress").style.width = `${Math.min(100, gameState.attempts / gameState.maxAttempts * 100)}%`;
      if (value === gameState.target) {
        gameState.finished = true;
        const points = Math.max(5, 60 - (gameState.attempts - 1) * 8);
        $("#game-status").textContent = `Cracked it in ${gameState.attempts} ${gameState.attempts === 1 ? "try" : "tries"}! The number was ${value}.`;
        $("#live-score").textContent = `Score: ${points}`; saveScore("guess", points, "Cipher solved!"); playSound(790);
      } else if (gameState.attempts >= gameState.maxAttempts) {
        gameState.finished = true; $("#game-status").textContent = `Out of tries! The number was ${gameState.target}. Start a new number to try again.`; saveScore("guess", 0); playSound(190);
      } else {
        const remaining = gameState.maxAttempts - gameState.attempts;
        $("#game-status").textContent = `${value < gameState.target ? "Too low" : "Too high"} — ${remaining} ${remaining === 1 ? "try" : "tries"} left.`;
        playSound(value < gameState.target ? 420 : 350);
      }
      input.value = "";
    };
    $("#submit-guess").addEventListener("click", guess);
    $("#guess-input").addEventListener("keydown", event => { if (event.key === "Enter") guess(); });
    $("#restart-game").addEventListener("click", () => { setupGuess(); $("#live-score").textContent = "Score: 0"; $("#guess-attempts").textContent = "0"; $("#guess-progress").style.width = "0%"; $("#game-status").textContent = "New number ready. Take your best shot!"; $("#guess-input").focus(); });
  }
  function setupRacing() {
    gameState.lane = 1; gameState.distance = 0; gameState.dodged = 0; gameState.running = false; gameState.enemies = [];
    const wrap = $("#race-wrap");
    const car = $("#race-player");
    const renderCar = () => { car.style.left = `${(gameState.lane + .5) / 3 * 100}%`; };
    const move = event => {
      if (!activeGame || activeGame !== "racing") return;
      if (["ArrowLeft", "ArrowRight", "a", "A", "d", "D"].includes(event.key)) event.preventDefault();
      if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") gameState.lane = Math.max(0, gameState.lane - 1);
      if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") gameState.lane = Math.min(2, gameState.lane + 1);
      renderCar();
    };
    gameState.keyHandler = move; window.addEventListener("keydown", move);
    $("#start-race").addEventListener("click", () => {
      if (gameState.running) return;
      gameState.running = true; $("#game-status").textContent = "Go! Weave through traffic.";
      $("#start-race").textContent = "Racing…";
      const spawnDelay = data.settings.difficulty === "easy" ? 1300 : data.settings.difficulty === "hard" ? 850 : 1050;
      const tickDelay = data.settings.difficulty === "easy" ? 50 : data.settings.difficulty === "hard" ? 35 : 40;
      const stepDistance = data.settings.difficulty === "easy" ? 4 : data.settings.difficulty === "hard" ? 6 : 5;
      gameState.spawn = setInterval(() => {
        if (!gameState.running) return;
        const lane = Math.floor(Math.random() * 3);
        const enemy = document.createElement("div"); enemy.className = "enemy-car"; enemy.textContent = "🚗";
        enemy.dataset.lane = lane; enemy.style.left = `${(lane + .5) / 3 * 100}%`; enemy.style.top = "-55px"; wrap.append(enemy);
        gameState.enemies.push({ element: enemy, lane, y: -55 });
      }, spawnDelay);
      gameState.loop = setInterval(() => {
        if (!gameState.running) return;
        gameState.distance += 1;
        $("#race-distance").textContent = gameState.distance * 5;
        for (let i = gameState.enemies.length - 1; i >= 0; i--) {
          const enemy = gameState.enemies[i]; enemy.y += stepDistance; enemy.element.style.top = `${enemy.y}px`;
          if (enemy.lane === gameState.lane && enemy.y > 174 && enemy.y < 240) { endRace(); return; }
          if (enemy.y > 255) { enemy.element.remove(); gameState.enemies.splice(i, 1); gameState.dodged++; $("#race-dodged").textContent = gameState.dodged; }
        }
      }, tickDelay);
    });
    $("#restart-game").addEventListener("click", () => { stopRaceTimers(); renderGame("racing"); });
    renderCar();
  }
  function stopRaceTimers() {
    if (!gameState) return;
    clearInterval(gameState.spawn); clearInterval(gameState.loop);
    gameState.enemies?.forEach(enemy => enemy.element.remove());
    if (gameState.keyHandler) window.removeEventListener("keydown", gameState.keyHandler);
  }
  function endRace() {
    gameState.running = false;
    clearInterval(gameState.spawn); clearInterval(gameState.loop);
    gameState.enemies?.forEach(enemy => enemy.element.remove());
    gameState.enemies = [];
    const score = gameState.dodged * 5 + Math.floor(gameState.distance / 4);
    $("#game-status").textContent = `Crash! You dodged ${gameState.dodged} cars and scored ${score} points.`;
    $("#start-race").textContent = "Race again"; $("#live-score").textContent = `Score: ${score}`;
    saveScore("racing", score, "Race over"); playSound(180);
  }
  function setupRunner() {
    const canvas = $("#runner-canvas");
    const ctx = canvas.getContext("2d");
    const ground = 184;
    gameState.player = { x: 54, y: ground - 32, width: 25, height: 32, velocity: 0 };
    gameState.obstacles = [];
    gameState.running = false;
    gameState.finished = false;
    gameState.frame = 0;
    gameState.cleared = 0;
    gameState.distance = 0;

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#0e1725";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#22d3ee14";
      for (let x = 0; x < canvas.width; x += 30) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ground); ctx.stroke();
      }
      ctx.fillStyle = "#15152a";
      ctx.fillRect(0, ground, canvas.width, canvas.height - ground);
      ctx.fillStyle = "#22d3ee";
      ctx.shadowColor = "#22d3ee";
      ctx.shadowBlur = 12;
      ctx.fillRect(0, ground, canvas.width, 2);
      ctx.shadowBlur = 0;
      const offset = (gameState.frame * 5) % 42;
      ctx.fillStyle = "#7b72a4";
      for (let x = -offset; x < canvas.width; x += 42) ctx.fillRect(x, ground + 18, 19, 2);

      const player = gameState.player;
      ctx.fillStyle = "#22d3ee";
      ctx.shadowColor = "#22d3ee";
      ctx.shadowBlur = 13;
      ctx.beginPath();
      ctx.roundRect(player.x, player.y, player.width, player.height, 7);
      ctx.fill();
      ctx.fillStyle = "#0b1720";
      ctx.fillRect(player.x + 15, player.y + 7, 4, 4);
      ctx.shadowBlur = 0;

      gameState.obstacles.forEach(obstacle => {
        ctx.fillStyle = "#fb7185";
        ctx.shadowColor = "#fb7185";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(obstacle.x, ground);
        ctx.lineTo(obstacle.x + obstacle.width / 2, ground - obstacle.height);
        ctx.lineTo(obstacle.x + obstacle.width, ground);
        ctx.closePath();
        ctx.fill();
      });
      ctx.shadowBlur = 0;
    };
    const jump = () => {
      if (!gameState.running || gameState.player.y < ground - gameState.player.height - 1) return;
      gameState.player.velocity = -11.5;
      playSound(610, .06);
    };
    const keyHandler = event => {
      if (activeGame !== "runner" || ![" ", "ArrowUp", "w", "W"].includes(event.key)) return;
      event.preventDefault();
      jump();
    };
    gameState.keyHandler = keyHandler;
    window.addEventListener("keydown", keyHandler);
    $("#jump-run").addEventListener("click", jump);
    canvas.addEventListener("pointerdown", jump);
    $("#start-run").addEventListener("click", () => {
      if (gameState.finished) { stopRunner(); renderGame("runner"); return; }
      if (gameState.running) return;
      gameState.running = true;
      $("#start-run").textContent = "Running…";
      $("#game-status").textContent = "Go! Jump over the neon barriers.";
      gameState.loop = setInterval(() => {
        gameState.frame++;
        const player = gameState.player;
        player.velocity += .58;
        player.y = Math.min(ground - player.height, player.y + player.velocity);
        if (player.y >= ground - player.height) player.velocity = 0;

        if (gameState.frame % 58 === 0) {
          gameState.obstacles.push({ x: canvas.width + 10, width: 23, height: 25 + Math.floor(Math.random() * 18) });
        }
        gameState.obstacles.forEach(obstacle => { obstacle.x -= 5; });
        gameState.obstacles = gameState.obstacles.filter(obstacle => {
          if (obstacle.x + obstacle.width < 0) { gameState.cleared++; return false; }
          return true;
        });

        const hit = gameState.obstacles.some(obstacle =>
          player.x + player.width - 4 > obstacle.x + 3 &&
          player.x + 4 < obstacle.x + obstacle.width - 3 &&
          player.y + player.height - 3 > ground - obstacle.height
        );
        gameState.distance = Math.floor(gameState.frame / 6);
        $("#runner-distance").textContent = gameState.distance;
        $("#runner-cleared").textContent = gameState.cleared;
        $("#live-score").textContent = `Score: ${Math.floor(gameState.distance / 2) + gameState.cleared * 5}`;
        draw();
        if (hit) finishRunner();
      }, 30);
    });
    $("#restart-game").addEventListener("click", () => { stopRunner(); renderGame("runner"); });
    draw();

    function finishRunner() {
      gameState.running = false;
      gameState.finished = true;
      clearInterval(gameState.loop);
      const score = Math.floor(gameState.distance / 2) + gameState.cleared * 5;
      $("#game-status").textContent = `Run over! You covered ${gameState.distance} m and cleared ${gameState.cleared} barriers.`;
      $("#start-run").textContent = "Run again";
      $("#live-score").textContent = `Score: ${score}`;
      saveScore("runner", score, "Run over");
      playSound(170);
    }
  }
  function stopRunner() {
    if (!gameState) return;
    clearInterval(gameState.loop);
    if (gameState.keyHandler) window.removeEventListener("keydown", gameState.keyHandler);
  }
  function setupBrain() {
    gameState.questions = [...BRAIN_QUESTIONS];
    for (let index = gameState.questions.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1));
      [gameState.questions[index], gameState.questions[swap]] = [gameState.questions[swap], gameState.questions[index]];
    }
    gameState.index = 0;
    gameState.score = 0;
    gameState.started = false;
    gameState.answered = false;
    $("#brain-options").hidden = true;
    $("#brain-options").addEventListener("click", event => {
      const choice = event.target.closest("[data-brain-choice]");
      if (!choice || gameState.answered || !gameState.started) return;
      gameState.answered = true;
      const question = gameState.questions[gameState.index];
      const correct = Number(choice.dataset.brainChoice) === question.answer;
      if (correct) gameState.score += 10;
      $$("#brain-options button").forEach(button => {
        button.disabled = true;
        if (Number(button.dataset.brainChoice) === question.answer) button.classList.add("correct");
      });
      if (!correct) choice.classList.add("incorrect");
      $("#live-score").textContent = `Score: ${gameState.score}`;
      $("#game-status").textContent = `${correct ? "Correct!" : "Not quite."} ${question.explain}`;
      playSound(correct ? 720 : 250);
      gameState.timeout = setTimeout(() => {
        gameState.index++;
        if (gameState.index >= gameState.questions.length) finishBrain();
        else showBrainQuestion();
      }, 950);
    });
    $("#start-brain").addEventListener("click", () => {
      if (gameState.index >= gameState.questions.length) {
        stopBrain();
        renderGame("brain");
        $("#start-brain").click();
        return;
      }
      gameState.started = true;
      $("#start-brain").hidden = true;
      $("#brain-options").hidden = false;
      showBrainQuestion();
    });
    $("#restart-game").addEventListener("click", () => { stopBrain(); renderGame("brain"); });
  }
  function showBrainQuestion() {
    const question = gameState.questions[gameState.index];
    gameState.answered = false;
    $("#brain-count").textContent = `QUESTION ${gameState.index + 1} / ${gameState.questions.length}`;
    $("#brain-question").textContent = question.prompt;
    $("#brain-progress").style.width = `${gameState.index / gameState.questions.length * 100}%`;
    $("#brain-options").innerHTML = question.choices.map((choice, index) =>
      `<button class="brain-option" data-brain-choice="${index}">${escapeHtml(choice)}</button>`
    ).join("");
    $("#game-status").textContent = "Choose your answer.";
  }
  function finishBrain() {
    gameState.started = false;
    $("#brain-count").textContent = "TEST COMPLETE";
    $("#brain-question").textContent = `You solved ${gameState.score / 10} of ${gameState.questions.length}.`;
    $("#brain-progress").style.width = "100%";
    $("#brain-options").hidden = true;
    $("#game-status").textContent = "Ready for another round? The question order changes every time.";
    $("#start-brain").hidden = false;
    $("#start-brain").textContent = "Play again";
    $("#live-score").textContent = `Score: ${gameState.score}`;
    saveScore("brain", gameState.score, "Brain test complete!");
    playSound(gameState.score >= 40 ? 800 : 540);
  }
  function stopBrain() {
    if (gameState?.timeout) clearTimeout(gameState.timeout);
  }
  function setupSnake() {
    const canvas = $("#snake-canvas");
    const ctx = canvas.getContext("2d");
    const cell = 22;
    const cols = Math.floor(canvas.width / cell), rows = Math.floor(canvas.height / cell);
    gameState.snake = [{ x: 7, y: 6 }, { x: 6, y: 6 }, { x: 5, y: 6 }];
    gameState.direction = { x: 1, y: 0 }; gameState.nextDirection = { x: 1, y: 0 };
    gameState.food = { x: 11, y: 6 }; gameState.score = 0; gameState.running = false; gameState.finished = false;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#ffffff08"; ctx.lineWidth = 1;
      for (let x = 0; x <= cols; x++) { ctx.beginPath(); ctx.moveTo(x * cell, 0); ctx.lineTo(x * cell, rows * cell); ctx.stroke(); }
      for (let y = 0; y <= rows; y++) { ctx.beginPath(); ctx.moveTo(0, y * cell); ctx.lineTo(cols * cell, y * cell); ctx.stroke(); }
      ctx.fillStyle = "#fb7185"; ctx.shadowColor = "#fb7185"; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(gameState.food.x * cell + cell / 2, gameState.food.y * cell + cell / 2, 7, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      gameState.snake.forEach((part, index) => { ctx.fillStyle = index ? "#16a085" : "#65f0c3"; ctx.shadowColor = "#22d3ee"; ctx.shadowBlur = index ? 0 : 10; ctx.beginPath(); ctx.roundRect(part.x * cell + 2, part.y * cell + 2, cell - 4, cell - 4, 5); ctx.fill(); });
      ctx.shadowBlur = 0;
    };
    const step = () => {
      gameState.direction = gameState.nextDirection;
      const head = { x: gameState.snake[0].x + gameState.direction.x, y: gameState.snake[0].y + gameState.direction.y };
      const eating = head.x === gameState.food.x && head.y === gameState.food.y;
      const body = eating ? gameState.snake : gameState.snake.slice(0, -1);
      if (head.x < 0 || head.x >= cols || head.y < 0 || head.y >= rows || body.some(part => part.x === head.x && part.y === head.y)) {
        gameState.running = false; gameState.finished = true; clearInterval(gameState.loop);
        $("#game-status").textContent = `Game over! You collected ${gameState.score} energy orbs.`;
        $("#start-snake").textContent = "Play again"; $("#live-score").textContent = `Score: ${gameState.score * 10}`;
        saveScore("snake", gameState.score * 10, "Snake over"); playSound(160); return;
      }
      gameState.snake.unshift(head);
      if (eating) {
        gameState.score++; $("#live-score").textContent = `Score: ${gameState.score * 10}`; playSound(680);
        do { gameState.food = { x: Math.floor(Math.random() * cols), y: Math.floor(Math.random() * rows) }; } while (gameState.snake.some(part => part.x === gameState.food.x && part.y === gameState.food.y));
      } else gameState.snake.pop();
      draw();
    };
    const setDirection = direction => {
      const dirs = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
      const next = dirs[direction];
      if (next && (next.x !== -gameState.direction.x || next.y !== -gameState.direction.y)) gameState.nextDirection = next;
    };
    const keyHandler = event => {
      if (!activeGame || activeGame !== "snake") return;
      const keyMap = { ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down", ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" };
      if (keyMap[event.key]) { event.preventDefault(); setDirection(keyMap[event.key]); }
      if ((event.key === " " || event.key === "Enter") && !gameState.running && !gameState.finished) begin();
    };
    gameState.keyHandler = keyHandler; window.addEventListener("keydown", keyHandler);
    $$("[data-dir]").forEach(button => {
      button.addEventListener("pointerdown", event => { event.preventDefault(); setDirection(button.dataset.dir); if (!gameState.running && !gameState.finished) begin(); });
      button.addEventListener("click", () => setDirection(button.dataset.dir));
    });
    let touchStart = null;
    canvas.addEventListener("touchstart", event => { const t = event.changedTouches[0]; touchStart = { x: t.clientX, y: t.clientY }; }, { passive: true });
    canvas.addEventListener("touchend", event => {
      if (!touchStart) return;
      const t = event.changedTouches[0], dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 15) setDirection(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
      touchStart = null;
      if (!gameState.running && !gameState.finished) begin();
    }, { passive: true });
    function begin() {
      if (gameState.running) return;
      if (gameState.finished) { stopSnake(); renderGame("snake"); return; }
      gameState.running = true; $("#start-snake").textContent = "Playing…"; $("#game-status").textContent = "Go! Grab those glowing orbs."; gameState.loop = setInterval(step, 145);
    }
    $("#start-snake").addEventListener("click", begin);
    $("#restart-game").addEventListener("click", () => { stopSnake(); renderGame("snake"); });
    draw();
  }
  function stopSnake() {
    if (gameState?.loop) clearInterval(gameState.loop);
    if (gameState?.keyHandler) window.removeEventListener("keydown", gameState.keyHandler);
  }
  function stopGame() {
    if (activeGame === "racing") stopRaceTimers();
    if (activeGame === "runner") stopRunner();
    if (activeGame === "brain") stopBrain();
    if (activeGame === "snake") stopSnake();
    activeGame = null; gameState = null;
  }
  document.addEventListener("click", event => {
    const nav = event.target.closest("[data-page]");
    if (nav) { event.preventDefault(); setPage(nav.dataset.page); return; }
    const play = event.target.closest("[data-play]");
    if (play) startGame(play.dataset.play);
  });
  $("#mobile-menu").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
  $("#quick-sound").addEventListener("click", () => {
    soundMuted = !soundMuted; data.settings.sound = !soundMuted; persist(); updateChrome();
    if (!soundMuted) playSound(660);
    toast(soundMuted ? "Sound effects muted." : "Sound effects on.");
  });
  document.addEventListener("keydown", event => { if (event.key === "Escape") $("#sidebar").classList.remove("open"); });
  updateChrome();
  setPage("home");
})();
