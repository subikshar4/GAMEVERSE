# GAMEVERSE

A browser-based mini-game arcade built with HTML, CSS, and vanilla JavaScript. Player profiles, settings, scores, and recent games are stored in the browser's LocalStorage; no backend or paid API is used.

## Run in VS Code

1. Open the `D:\GAMEVERSE` folder in Visual Studio Code.
2. Install the **Live Server** extension by Ritwick Dey if it is not already installed.
3. In the Explorer, right-click `index.html` and choose **Open with Live Server** (or click **Go Live** in the status bar).
4. The site opens in your browser. The app also works by opening `index.html` directly, but Live Server is recommended while editing.

No package installation or build step is required. An internet connection is only needed to load the optional Google Fonts; the app itself runs locally.

## Games

- **Neon Showdown** — Rock Paper Scissors against a randomized bot.
- **Neon Rush** — use the arrow keys or A/D to dodge traffic. A collision ends the run.
- **Pulse Runner** — jump over barriers with Space, Up, or the on-screen jump button.
- **Cipher 42** — guess the hidden number in a limited number of attempts.
- **Brain Test** — solve five original logic and pattern questions for points.
- **Cyber Snake** — collect energy with arrow keys/WASD, on-screen direction buttons, or touch swipes.

## Saved data

GAMEVERSE saves the username, avatar, profile statistics, per-game records, recent games, and preferences in LocalStorage for this browser. Use **Settings → Reset all game data** to clear it. The leaderboard is local to the current browser and device.
