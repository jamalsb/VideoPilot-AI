# VideoPilot AI

Live site: https://videopilot-ai.pages.dev

A free, browser-based AI video enhancer. Video frames are processed locally on the visitor's device using WebGPU and Real-ESRGAN. The app does not upload user videos to a server.

## Features in this first release

- Local video selection (MP4, MOV, WebM where supported by the browser)
- Real-ESRGAN AI enhancement using WebGPU
- Three-second test preview and full-video processing
- MP4 output with the original audio track
- Downloadable result
- Responsive interface; no account or server-side video storage

## Important compatibility notes

- Requires a recent desktop Chrome or Edge browser with WebGPU and WebCodecs support.
- Many mobile browsers do not expose the required WebGPU features.
- Processing speed depends on the user's GPU, video resolution, duration and browser.
- This release supports 2× or Full HD output. 4K export is not enabled in this version.
- Keep the browser tab open during processing.
- The first run downloads the AI model and ONNX runtime. The model is cached by the browser where supported.

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

The static site is generated in `dist/` and can be hosted on Cloudflare Pages or GitHub Pages.

## Credits and licenses

The AI video engine is powered by [webgpu-video-upscaler](https://github.com/flreey/webgpu-video-upscaler) (MIT), which uses ONNX Runtime Web (MIT), Mediabunny (MPL-2.0), and Real-ESRGAN general-x4v3 model weights (BSD 3-Clause). Their respective licenses remain applicable. See the upstream project's [third-party notices](https://github.com/flreey/webgpu-video-upscaler/blob/main/THIRD_PARTY_NOTICES.md).

VideoPilot AI is an independent interface and is not affiliated with ToHD.
