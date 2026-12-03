(() => {
  const statusLabel = document.querySelector("#loading-status");
  const startButton = document.querySelector("#start-button");
  const canvas = document.querySelector("#game-canvas");

  const gameScripts = [
    "./src/graphics/ProceduralTextures.js",
    "./src/core/Input.js",
    "./src/core/Time.js",
    "./src/systems/AudioSystem.js",
    "./src/systems/DayNightSystem.js",
    "./src/systems/WeatherSystem.js",
    "./src/systems/StatsSystem.js",
    "./src/systems/VillageProgressSystem.js",
    "./src/systems/QuestSystem.js",
    "./src/systems/JarlSystem.js",
    "./src/systems/InteractionSystem.js",
    "./src/entities/Player.js",
    "./src/entities/Villager.js",
    "./src/entities/Boat.js",
    "./src/world/World.js",
    "./src/graphics/WorldEffects.js",
    "./src/ui/HUD.js",
    "./src/core/Game.js",
  ];

  const threeSources = [
    "https://unpkg.com/three@0.160.0/build/three.min.js",
    "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js",
    "https://cdnjs.cloudflare.com/ajax/libs/three.js/r160/three.min.js",
  ];

  function setStatus(text, isError = false) {
    if (!statusLabel) return;
    statusLabel.textContent = text;
    statusLabel.style.color = isError ? "#ff9e85" : "";
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  function hasWebGLSupport() {
    try {
      const testCanvas = document.createElement("canvas");
      return Boolean(
        window.WebGLRenderingContext &&
        (testCanvas.getContext("webgl2") ||
          testCanvas.getContext("webgl") ||
          testCanvas.getContext("experimental-webgl"))
      );
    } catch (_error) {
      return false;
    }
  }

  async function loadThree() {
    let lastError = null;
    for (const source of threeSources) {
      try {
        setStatus(`Loading 3D engine from ${new URL(source).hostname}...`);
        await loadScript(source);
        if (window.THREE) {
          return;
        }
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError ?? new Error("Three.js could not be loaded.");
  }

  async function loadGameFiles() {
    for (const file of gameScripts) {
      setStatus(`Forging ${file.replace("./src/", "")}...`);
      await loadScript(file);
    }
  }

  async function boot() {
    if (!hasWebGLSupport()) {
      setStatus("WebGL is not available in this browser.", true);
      if (startButton) startButton.textContent = "WebGL Required";
      return;
    }

    try {
      window.VikingGame = window.VikingGame || {};
      await loadThree();
      await loadGameFiles();

      if (!window.VikingGame.Game) {
        throw new Error("Game bootstrap failed.");
      }

      const game = new window.VikingGame.Game(canvas);
      window.vikingIslandGame = game;
      game.init();

      setStatus("The fjord awaits. Choose your calling to begin.");
      if (startButton) {
        startButton.disabled = false;
        startButton.textContent = "New Saga";
      }
    } catch (error) {
      console.error(error);
      setStatus("Failed to awaken the fjord. Check connection or console logs.", true);
      if (startButton) startButton.textContent = "Load Failed";
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
