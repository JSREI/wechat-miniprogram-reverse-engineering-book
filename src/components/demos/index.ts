import type { ComponentType } from 'react';
import { AnatomyDemo } from './AnatomyDemo';
import { ParseDemo } from './ParseDemo';
import { DecryptDemo } from './DecryptDemo';
import { UnpackDemo } from './UnpackDemo';
import { CaptureDemo } from './CaptureDemo';
import { HuntDemo } from './HuntDemo';
import { ReplayDemo } from './ReplayDemo';
import { WasmDemo } from './WasmDemo';
import { DiagnoseDemo } from './DiagnoseDemo';

export const DEMOS: Record<string, ComponentType> = {
  anatomy: AnatomyDemo,
  parse: ParseDemo,
  decrypt: DecryptDemo,
  unpack: UnpackDemo,
  capture: CaptureDemo,
  hunt: HuntDemo,
  replay: ReplayDemo,
  wasm: WasmDemo,
  diagnose: DiagnoseDemo,
};
