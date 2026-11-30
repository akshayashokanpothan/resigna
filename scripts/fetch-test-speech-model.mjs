// Downloads the small Whisper model the transcription e2e test uses into
// public/models (not committed). Skips files that are already there.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const MODEL = 'Xenova/whisper-tiny';
const FILES = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx',
];
const root = join(process.cwd(), 'public', 'models', MODEL);
for (const file of FILES) {
  const to = join(root, file);
  if (existsSync(to)) continue;
  const res = await fetch(`https://huggingface.co/${MODEL}/resolve/main/${file}`);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, Buffer.from(await res.arrayBuffer()));
  console.log(`Downloaded ${file}`);
}
