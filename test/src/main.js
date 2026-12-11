/*
 * Wobkot PS4 Host
 * Exploit com inicialização manual ou automática.
 * Envio automático de payload ao GoldHEN BinLoader.
 */

var STORAGE_KEY = 'wobkot-user-settings';
var settings = { autoStart: false, delay: 5 };
var exploitStarted = false;
var autoStartTimer = null;
var ui = {};

// ======================================
// Configurações
// ======================================

function loadSettings() {
  try {
    var saved = localStorage.getItem(STORAGE_KEY);

    if (saved) {
      var parsed = JSON.parse(saved);

      if (typeof parsed.autoStart === 'boolean') {
        settings.autoStart = parsed.autoStart;
      }

      if (typeof parsed.delay === 'number' && isFinite(parsed.delay)) {
        settings.delay = Math.max(0, Math.min(60, Math.round(parsed.delay)));
      }
    }
  } catch (e) {}
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (e) {}
}

function renderSettings() {
  ui.autoBtn.textContent = settings.autoStart ? 'ATIVADO' : 'DESATIVADO';
  ui.autoBtn.className = settings.autoStart ? 'enabled' : '';
  ui.autoBtn.setAttribute('aria-pressed', settings.autoStart ? 'true' : 'false');
  ui.delayValue.textContent = settings.delay + ' s';
}

// ======================================
// Interface
// ======================================

function showHome() {
  ui.home.style.display = 'block';
  ui.run.style.display = 'none';
}

function showRun() {
  ui.home.style.display = 'none';
  ui.run.style.display = 'block';
  ui.back.className = 'hidden';
  ui.mark.className = '';
}

function setStatus(title, detail, finished) {
  ui.status.textContent = title;
  ui.detail.textContent = detail || '';

  if (finished) {
    ui.mark.className = 'done';
    ui.back.className = '';
  }
}

function cancelAutoStart() {
  if (autoStartTimer !== null) {
    clearTimeout(autoStartTimer);
    autoStartTimer = null;
  }
}

// ======================================
// Logger
// ======================================

var logger = {
  verbose: false,

  init: function () {},

  info: function (msg) {
    var clean = String(msg).replace(/\s+/g, ' ').trim();
    setStatus('Executando exploit...', clean, false);
  },

  error: function (msg) {
    var clean = String(msg).replace(/\s+/g, ' ').trim();
    setStatus('Falha na execução', clean, true);
  },

  debug: function () {}
};

window.logger = logger;

window.onerror = function (message, source, line, column, error) {
  var msg = error && error.message ? error.message : String(message);
  logger.error(msg);
  return true;
};

window.onunhandledrejection = function (event) {
  var err = event && event.reason;
  logger.error(err && err.message ? err.message : String(err));
};

// ======================================
// Carregamento de arquivos
// ======================================

function load_script(src) {
  return new Promise(function (resolve, reject) {
    var script = document.createElement('script');

    script.src = src;
    script.onload = resolve;

    script.onerror = function () {
      reject(new Error('Falha ao carregar: ' + src));
    };

    document.head.appendChild(script);
  });
}

async function load_file(src) {
  var res = await fetch(src);

  if (!res.ok) {
    throw new Error('HTTP ' + res.status + ': ' + src);
  }

  var buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

// ======================================
// GoldHEN BinLoader
// ======================================

var GOLDHEN_PAYLOADER_URL = 'http://127.0.0.1:9090/';
var GOLDHEN_PAYLOAD_PATH = 'src/payloads/payload.bin';

async function sendPayloadSilently(payloadPath) {
  try {
    var payload = await load_file(payloadPath);

    if (!payload || payload.length === 0) {
      return false;
    }

    await fetch(GOLDHEN_PAYLOADER_URL, {
      method: 'POST',
      mode: 'no-cors',
      body: payload
    });

    return true;
  } catch (e) {
    return false;
  }
}

window.load_script = load_script;
window.load_file = load_file;
window.sendPayloadSilently = sendPayloadSilently;

// ======================================
// Sequência do exploit
// ======================================

async function runExploit() {
  await load_script('src/misc.js');

  version.init();

  if (version.console !== 4) {
    throw new Error(
      'Host exclusivo para PS4. Console detectado: PlayStation ' + version.console
    );
  }

  await load_script('src/ps4/impl.js');
  await load_script('src/userland.js');

  await userland_main();

  await load_script('src/kernel.js');

  await kernel_main();
}

// ======================================
// Execução principal + envio automático
// ======================================

async function startExploit() {
  if (exploitStarted) return;

  exploitStarted = true;
  cancelAutoStart();
  showRun();

  setStatus(
    'Preparando exploit...',
    'Inicializando componentes do PS4.',
    false
  );

  try {
    await runExploit();

    // Envia o payload automaticamente após o exploit.
    // Nenhuma mensagem é exibida na interface.
    await sendPayloadSilently(GOLDHEN_PAYLOAD_PATH);

    setStatus(
      'Processo concluído',
      'Voltando ao início...',
      true
    );

    setTimeout(showHome, 2500);

  } catch (err) {
    setStatus(
      'Falha na execução',
      err && err.message ? err.message : String(err),
      true
    );
  }
}

// ======================================
// Inicialização automática
// ======================================

function scheduleAutoStart() {
  cancelAutoStart();

  if (!settings.autoStart || exploitStarted) return;

  ui.readySub.textContent = settings.delay === 0
    ? 'Inicialização automática ativada: iniciando agora.'
    : 'Inicialização automática em ' + settings.delay + ' segundos.';

  if (settings.delay === 0) {
    startExploit();
    return;
  }

  autoStartTimer = setTimeout(function () {
    autoStartTimer = null;
    startExploit();
  }, settings.delay * 1000);
}

// ======================================
// Inicialização da interface
// ======================================

function initWobkotUI() {
  ui.home = document.getElementById('home-view');
  ui.run = document.getElementById('run-view');
  ui.start = document.getElementById('startBtn');
  ui.autoBtn = document.getElementById('autoBtn');
  ui.delayValue = document.getElementById('delayValue');
  ui.minus = document.getElementById('minusBtn');
  ui.plus = document.getElementById('plusBtn');
  ui.status = document.getElementById('status');
  ui.detail = document.getElementById('statusDetail');
  ui.mark = document.getElementById('runMark');
  ui.back = document.getElementById('backBtn');
  ui.readySub = document.getElementById('ready-sub');

  loadSettings();
  renderSettings();

  ui.start.addEventListener('click', startExploit);

  ui.autoBtn.addEventListener('click', function () {
    settings.autoStart = !settings.autoStart;

    saveSettings();
    renderSettings();
    cancelAutoStart();

    if (settings.autoStart) {
      scheduleAutoStart();
    } else {
      ui.readySub.textContent =
        'Inicie o processo manualmente ou configure a inicialização automática.';
    }
  });

  ui.minus.addEventListener('click', function () {
    settings.delay = Math.max(0, settings.delay - 1);

    saveSettings();
    renderSettings();

    if (settings.autoStart) scheduleAutoStart();
  });

  ui.plus.addEventListener('click', function () {
    settings.delay = Math.min(60, settings.delay + 1);

    saveSettings();
    renderSettings();

    if (settings.autoStart) scheduleAutoStart();
  });

  ui.back.addEventListener('click', showHome);

  if (settings.autoStart) {
    scheduleAutoStart();
  }
}

document.addEventListener('DOMContentLoaded', initWobkotUI);