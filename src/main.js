import { Upscaler, checkWebGPU, targetSize } from 'webgpu-video-upscaler';
import './style.css';

const $ = (id) => document.getElementById(id);
const fileInput = $('videoFile');
const dropzone = $('dropzone');
const outputSelect = $('output');
const previewBtn = $('previewBtn');
const fullBtn = $('fullBtn');
const cancelBtn = $('cancelBtn');
const upscaler = new Upscaler();
const modelBase = 'https://cdn.jsdelivr.net/npm/webgpu-video-upscaler@0.1.1/models/';
const wasmUrl = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort-wasm-simd-threaded.jsep.wasm';

let selectedFile = null;
let metadata = null;
let gpuMode = 'none';
let controller = null;
let originalUrl = null;
let resultUrl = null;
let lastSpeed = null;

const formatTime = (seconds) => {
  if (!Number.isFinite(seconds)) return 'Unknown duration';
  const s = Math.max(0, Math.floor(seconds));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((n) => String(n).padStart(2, '0')).join(':');
};
const formatBytes = (bytes) => bytes < 1e6 ? (bytes / 1024).toFixed(0) + ' KB' : (bytes / 1e6).toFixed(1) + ' MB';

function setMessage(id, message) {
  const el = $(id);
  el.textContent = message;
  el.hidden = !message;
}
function refresh() {
  const busy = !!controller;
  const canRun = !!selectedFile && !!metadata && gpuMode !== 'none' && !busy;
  const target = metadata ? targetSize(metadata.w, metadata.h, outputSelect.value) : null;
  const alreadyLarge = target && target.width === metadata.w && target.height === metadata.h;
  previewBtn.disabled = !canRun || alreadyLarge;
  fullBtn.disabled = !canRun || alreadyLarge;
  outputSelect.disabled = busy;
  fileInput.disabled = busy;
  cancelBtn.hidden = !busy;
  $('progressWrap').hidden = !busy;
  if (selectedFile && metadata && alreadyLarge) {
    setMessage('infoMessage', 'This video is already at or above the selected output size. Choose 2× output if you want to enlarge it.');
  } else if (selectedFile && gpuMode === 'none') {
    setMessage('infoMessage', 'WebGPU is not available in this browser. Please open this site in an up-to-date desktop Chrome or Edge browser with WebGPU support.');
  } else if (selectedFile) {
    setMessage('infoMessage', '');
  }
}
async function detectGPU() {
  const status = $('gpuStatus');
  try { gpuMode = await checkWebGPU(); } catch { gpuMode = 'none'; }
  $('gpuStatus').textContent = gpuMode === 'fp16' ? '✓ WebGPU ready · Fast AI mode available' : gpuMode === 'fp32' ? '✓ WebGPU ready · Compatibility mode (slower)' : 'WebGPU unavailable · Use desktop Chrome or Edge on a supported computer';
  $('gpuStatus').classList.toggle('gpu-unavailable', gpuMode === 'none');
  refresh();
}
function clearResult() {
  if (resultUrl) URL.revokeObjectURL(resultUrl);
  resultUrl = null;
  $('results').hidden = true;
}
function clearFile() {
  selectedFile = null;
  metadata = null;
  if (originalUrl) URL.revokeObjectURL(originalUrl);
  originalUrl = null;
  fileInput.value = '';
  $('fileSummary').hidden = true;
  dropzone.hidden = false;
  clearResult();
  setMessage('errorMessage', '');
  setMessage('infoMessage', '');
  refresh();
}
function loadFile(file) {
  if (!file) return;
  const allowed = /\.(mp4|mov|webm)$/i.test(file.name) || ['video/mp4', 'video/quicktime', 'video/webm'].includes(file.type);
  if (!allowed) { setMessage('errorMessage', 'Please choose an MP4, MOV or WebM video.'); return; }
  if (file.size === 0) { setMessage('errorMessage', 'This file appears to be empty. Please choose another video.'); return; }
  clearFile();
  selectedFile = file;
  originalUrl = URL.createObjectURL(file);
  const probe = document.createElement('video');
  probe.preload = 'metadata';
  probe.src = originalUrl;
  probe.onloadedmetadata = () => {
    metadata = { w: probe.videoWidth, h: probe.videoHeight, d: probe.duration };
    $('fileName').textContent = file.name;
    $('fileMeta').textContent = metadata.w + ' × ' + metadata.h + ' · ' + formatTime(metadata.d) + ' · ' + formatBytes(file.size);
    $('fileSummary').hidden = false;
    dropzone.hidden = true;
    $('originalVideo').src = originalUrl;
    setMessage('errorMessage', '');
    refresh();
  };
  probe.onerror = () => {
    setMessage('errorMessage', 'Your browser could not read this video. Try an MP4 encoded with H.264.');
    clearFile();
  };
}
fileInput.addEventListener('change', () => loadFile(fileInput.files?.[0]));
$('removeFile').addEventListener('click', clearFile);
outputSelect.addEventListener('change', refresh);
for (const eventName of ['dragenter', 'dragover']) {
  dropzone.addEventListener(eventName, (event) => { event.preventDefault(); dropzone.classList.add('dragging'); });
}
for (const eventName of ['dragleave', 'drop']) {
  dropzone.addEventListener(eventName, (event) => { event.preventDefault(); dropzone.classList.remove('dragging'); });
}
dropzone.addEventListener('drop', (event) => loadFile(event.dataTransfer?.files?.[0]));

function showProgress(progress, totalGuess) {
  const bar = $('progressBar');
  const percent = $('progressPercent');
  if (progress.stage === 'model') {
    const ratio = progress.bytes ? (progress.loaded || 0) / progress.bytes : 0;
    bar.style.width = Math.round(ratio * 100) + '%';
    percent.textContent = Math.round(ratio * 100) + '%';
    $('statusText').textContent = 'Downloading AI model and runtime for first use…';
  } else if (progress.stage === 'prepare') {
    bar.style.width = '8%'; percent.textContent = '…';
    $('statusText').textContent = 'Preparing your graphics processor…';
  } else if (progress.stage === 'frames') {
    const total = progress.total || totalGuess;
    const ratio = Math.min(1, (progress.done || 0) / Math.max(1, total));
    bar.style.width = Math.max(2, Math.round(ratio * 100)) + '%';
    percent.textContent = Math.round(ratio * 100) + '%';
    $('statusText').textContent = 'Enhancing frame ' + (progress.done || 0) + ' of about ' + Math.round(total) + '…';
  } else {
    bar.style.width = '100%'; percent.textContent = 'Almost done';
    $('statusText').textContent = 'Creating your enhanced MP4…';
  }
}
async function run(seconds) {
  if (!selectedFile || !metadata || controller) return;
  controller = new AbortController();
  clearResult();
  setMessage('errorMessage', '');
  $('progressBar').style.width = '0%';
  $('progressPercent').textContent = '0%';
  $('statusText').textContent = 'Starting AI engine…';
  refresh();
  const started = performance.now();
  const estimatedFrames = (seconds ?? metadata.d) * 30;
  try {
    const result = await upscaler.upscale(selectedFile, {
      output: outputSelect.value,
      seconds,
      modelBase,
      wasmUrl,
      signal: controller.signal,
      onProgress: (p) => showProgress(p, estimatedFrames)
    });
    lastSpeed = result.msPerFrame;
    resultUrl = URL.createObjectURL(result.file);
    $('enhancedVideo').src = resultUrl;
    $('enhancedCaption').textContent = 'AI ENHANCED · ' + result.width + ' × ' + result.height;
    $('downloadLink').href = resultUrl;
    $('downloadLink').download = result.file.name || 'videopilot-enhanced.mp4';
    $('results').hidden = false;
    const elapsed = Math.round((performance.now() - started) / 1000);
    setMessage('infoMessage', 'Finished ' + result.frames + ' frames in ' + formatTime(elapsed) + '. Output: ' + result.width + ' × ' + result.height + '.');
    $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    if (error?.name !== 'AbortError') setMessage('errorMessage', error?.message || 'The video could not be processed. Try a shorter H.264 MP4 clip or another supported browser.');
  } finally {
    controller = null;
    refresh();
  }
}
previewBtn.addEventListener('click', () => run(3));
fullBtn.addEventListener('click', () => run(undefined));
cancelBtn.addEventListener('click', () => controller?.abort());
window.addEventListener('beforeunload', () => {
  upscaler.dispose();
  if (originalUrl) URL.revokeObjectURL(originalUrl);
  if (resultUrl) URL.revokeObjectURL(resultUrl);
});
detectGPU();