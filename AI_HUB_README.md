# AI Hub (GitHub Pages)

AI Hub is a static, browser-local AI playground. It uses WebLLM/WebGPU so it does not require a provider API key or a server.

## Features
- Single-model chat
- Blind Arena comparison (models are run one after another to avoid loading two large models into memory)
- Two-model answer view (also sequential on one device)
- Shared model selector used by the Family Calendar AI assistant

## Requirements and limits
- A modern browser with WebGPU support.
- First use downloads model files to the browser cache; this can be hundreds of MB.
- Inference runs on the visitor's device. Speed, memory, battery use, and supported models depend on the device/browser.
- No server-side unlimited inference is provided. There is no API-key issuance or provider quota bypass.
- Do not enter sensitive personal information into model prompts.

## Pages
- AI Hub: `/calender/ai-hub/` on the repository's GitHub Pages site.
- Calendar: repository root.

The GitHub Actions Pages workflow publishes the repository root, including this folder.


## Deployment
A push to `main` triggers `.github/workflows/static.yml`, which publishes the entire repository to GitHub Pages. Open the repository's **Settings → Pages** and make sure the build source is **GitHub Actions**. The AI Hub page lives at `/calender/ai-hub/` under the Pages domain.
