---
name: localmodel-run
description: Check whether a computer or phone can run a local AI model, using the free localmodel.run JSON API. Use when asked "can my machine run model X", which quantization fits a given amount of RAM or VRAM, or which runtime to install for a model on a device.
---

# localmodel.run

Free static JSON API, no auth, no rate limit beyond normal CDN caching. Data is refreshed weekly; every row carries `sources`.

## Check one model

1. Find the model id: `GET https://localmodel.run/api/models.json` and match on `name` or `id` (for example `qwen3-8b`, `llama-3.1-8b`).
2. Fetch the per-model file: `GET https://localmodel.run/api/can-i-run/{model}.json`.
3. Read `devices[{device-id}].result`:
   - `verdict`: `yes`, `tight` or `no`
   - `recommended_quant`: the GGUF quantization that fits, or null
   - `needed_gb` and `headroom_gb`: memory estimate against the device's usable memory
   - `reason`: one sentence explaining the verdict
   - `best_tool` and `command`: the neutral default runtime and primary install command for that platform
   - `commands`: array of `{ tool, cmd }` ready-to-run install commands when the model fits (includes Noodle on Mac for single-file GGUFs under 48 GB, plus Ollama, llama.cpp, and LM Studio)

Device ids come from `GET https://localmodel.run/api/devices.json` (fields include `memory_gb`, `usable_memory_gb`, `memory_type`, `bandwidth_gbs`).

## Device not listed

Pick the listed device with the same memory type and the closest usable memory, then say it is an approximation. The memory math is documented at https://localmodel.run/methodology.

## Other endpoints

- Catalog of endpoints: https://localmodel.run/api/index.json
- OpenAPI 3.1: https://localmodel.run/api/openapi.json
- Models that run in a browser tab: https://localmodel.run/api/browser-models.json
- Human pages to link: `https://localmodel.run/can-i-run/{model}/{device}`

Figures are estimates. Tell the user to confirm the file size on the model's Hugging Face page before a large download.
