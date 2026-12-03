class UIManager {
  constructor() {
    this.highScore = 0;
    this.loadHighScore();
    
    // UI elements cache
    this.hud = document.getElementById('hud');
    this.hudScore = document.getElementById('hud-score');
    this.hudCombo = document.getElementById('hud-combo');
    this.hudShields = document.getElementById('hud-shields');
    this.hudLives = document.getElementById('hud-lives');
    this.hudDash = document.getElementById('hud-dash');
    this.hudHighScore = document.getElementById('hud-highscore');
    
    this.mainMenu = document.getElementById('main-menu');
    this.pauseMenu = document.getElementById('pause-menu');
    this.gameOverMenu = document.getElementById('game-over-menu');
    
    this.finalScore = document.getElementById('final-score');
    this.finalCores = document.getElementById('final-cores');
    this.finalTime = document.getElementById('final-time');
    
    this.volumeSlider = document.getElementById('volume-slider');
    
    this.onPlayClick = null;
    this.onResumeClick = null;
    this.onRestartClick = null;
    this.onQuitClick = null;

    this._lastScore = -1;
    this._lastCombo = -1;
    this._lastPower = -1;
    this._lastLives = -1;
    this._lastDash = null;
  }

  init(callbacks) {
    this.onPlayClick = callbacks.play;
    this.onResumeClick = callbacks.resume;
    this.onRestartClick = callbacks.restart;
    this.onQuitClick = callbacks.quit;

    // Set high score initial UI state
    this.hudHighScore.textContent = this.padZero(this.highScore, 6);

    // Setup button event listeners
    document.getElementById('btn-play').addEventListener('click', () => {
      audio.init(); // initialize Web Audio context
      if (this.onPlayClick) this.onPlayClick();
    });

    document.getElementById('btn-resume').addEventListener('click', () => {
      if (this.onResumeClick) this.onResumeClick();
    });

    const restartButtons = ['btn-restart', 'btn-restart-pause'];
    restartButtons.forEach(id => {
      document.getElementById(id).addEventListener('click', () => {
        if (this.onRestartClick) this.onRestartClick();
      });
    });

    const quitButtons = ['btn-quit-pause', 'btn-menu'];
    quitButtons.forEach(id => {
      document.getElementById(id).addEventListener('click', () => {
        if (this.onQuitClick) this.onQuitClick();
      });
    });

    // Volume Slider listener
    this.volumeSlider.addEventListener('input', (e) => {
      const vol = e.target.value / 100;
      audio.setVolume(vol);
    });
    
    // Set slider initial state to match audio volume
    this.volumeSlider.value = audio.volume * 100;

    // Automatically blur all buttons after click to prevent Space/keys from re-triggering them
    document.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.currentTarget.blur();
      });
    });
  }

  showMainMenu() {
    this.mainMenu.classList.remove('hidden');
    this.pauseMenu.classList.add('hidden');
    this.gameOverMenu.classList.add('hidden');
    this.hud.classList.add('hidden');
  }

  showHUD() {
    this.hud.classList.remove('hidden');
  }

  hideAllScreens() {
    this.mainMenu.classList.add('hidden');
    this.pauseMenu.classList.add('hidden');
    this.gameOverMenu.classList.add('hidden');
  }

  showPauseMenu() {
    this.pauseMenu.classList.remove('hidden');
  }

  hidePauseMenu() {
    this.pauseMenu.classList.add('hidden');
  }

  showGameOverMenu(score, cores, time) {
    this.gameOverMenu.classList.remove('hidden');
    this.hud.classList.add('hidden');
    
    this.finalScore.textContent = score;
    this.finalCores.textContent = cores;
    this.finalTime.textContent = time.toFixed(1) + 's';

    // Update High Score if needed
    if (score > this.highScore) {
      this.highScore = score;
      this.saveHighScore();
      this.hudHighScore.textContent = this.padZero(this.highScore, 6);
    }
  }

  updateHUD(score, combo, powerLevel, lives, isDashReady) {
    if (score !== this._lastScore) {
      this._lastScore = score;
      this.hudScore.textContent = this.padZero(score, 6);
    }
    if (combo !== this._lastCombo) {
      this._lastCombo = combo;
      this.hudCombo.textContent = 'x' + combo;
    }

    if (powerLevel !== this._lastPower) {
      this._lastPower = powerLevel;
      const powerSegments = this.hudShields.children;
      for (let i = 0; i < powerSegments.length; i++) {
        powerSegments[i].classList.toggle('active', i < powerLevel);
      }
    }

    if (this.hudLives && lives !== this._lastLives) {
      this._lastLives = lives;
      const livesSegments = this.hudLives.children;
      for (let i = 0; i < livesSegments.length; i++) {
        livesSegments[i].classList.toggle('active', i < lives);
      }
    }

    if (isDashReady !== this._lastDash) {
      this._lastDash = isDashReady;
      this.hudDash.textContent = isDashReady ? 'READY' : 'CHARGING';
      this.hudDash.classList.toggle('ready', !!isDashReady);
    }
  }

  loadHighScore() {
    try {
      const saved = localStorage.getItem('neon_runner_high_score');
      if (saved) {
        this.highScore = parseInt(saved, 10) || 0;
      }
    } catch (e) {
      console.warn('Unable to access localStorage for high score: ', e);
    }
  }

  saveHighScore() {
    try {
      localStorage.setItem('neon_runner_high_score', this.highScore.toString());
    } catch (e) {
      console.warn('Unable to save to localStorage: ', e);
    }
  }

  padZero(num, size) {
    let s = num + "";
    while (s.length < size) s = "0" + s;
    return s;
  }
}

// Expose globally
window.ui = new UIManager();
