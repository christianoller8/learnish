// Windows DPAPI (CurrentUser) cipher for the API key through Windows PowerShell 5.1 (MEJORAS R16).
//
// The secret travels ONLY through stdin (base64 of its UTF-8 bytes so the code page never matters): it is never an
// argument and never an environment variable, so it cannot show up in a process listing.
import { execFileSync as nodeExecFileSync } from 'node:child_process';

const ENTROPY = 'learnish/anthropic/v1';

const PRELUDE = `$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Security
$entropy = [Text.Encoding]::UTF8.GetBytes('${ENTROPY}')
$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
$in = [Convert]::FromBase64String(([Console]::In.ReadToEnd()).Trim())
`;

export const dpapiScripts = Object.freeze({
  protect: `${PRELUDE}[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($in, $entropy, $scope))`,
  unprotect: `${PRELUDE}[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Unprotect($in, $entropy, $scope))`,
});

const encodeCommand = (script) => Buffer.from(script, 'utf16le').toString('base64');

/**
 * @param {{ execFileSync?: typeof nodeExecFileSync }} [options]
 * @returns {import('../../types.js').SecretCipher}
 */
export function createDpapiCipher({ execFileSync = nodeExecFileSync } = {}) {
  const run = (script, input) => {
    // Windows PowerShell 5.1 runs nothing (and says nothing) when -EncodedCommand comes after -NonInteractive or
    // -ExecutionPolicy, so the switches go after the command. stderr is ignored: it only carries progress records.
    const out = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-EncodedCommand', encodeCommand(script), '-NonInteractive', '-ExecutionPolicy', 'Bypass'],
      { input, encoding: 'utf8', windowsHide: true, timeout: 20000, stdio: ['pipe', 'pipe', 'ignore'] },
    );
    const text = String(out ?? '').trim();
    if (!text) throw new Error('PowerShell devolvió una respuesta vacía (empty)');
    return text;
  };

  return {
    name: 'dpapi',
    encrypt: (plain) => run(dpapiScripts.protect, Buffer.from(plain, 'utf8').toString('base64')),
    decrypt: (stored) => Buffer.from(run(dpapiScripts.unprotect, stored), 'base64').toString('utf8'),
  };
}
