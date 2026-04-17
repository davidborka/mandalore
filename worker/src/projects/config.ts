import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import YAML from 'yaml';
import {
  ProjectConfigSchema,
  type ProjectConfig,
} from '@mandalore/shared';

/**
 * Read/write the per-project `.factory/project.yaml` override file.
 *
 * A project may override any of the factory defaults by placing this file
 * in its repo root. Values not specified fall back to the factory defaults.
 * The schema is enforced on every read so malformed configs fail loudly.
 */

export const PROJECT_CONFIG_RELPATH = '.factory/project.yaml';

export async function readProjectConfig(
  projectCheckoutPath: string,
): Promise<ProjectConfig | null> {
  const path = resolve(projectCheckoutPath, PROJECT_CONFIG_RELPATH);
  if (!existsSync(path)) return null;
  const raw = await readFile(path, 'utf8');
  const parsed = YAML.parse(raw);
  return ProjectConfigSchema.parse(parsed);
}

export async function writeProjectConfig(
  projectCheckoutPath: string,
  config: ProjectConfig,
): Promise<void> {
  const path = resolve(projectCheckoutPath, PROJECT_CONFIG_RELPATH);
  const validated = ProjectConfigSchema.parse(config);
  const yaml = YAML.stringify(validated, { indent: 2 });
  await writeFile(
    path,
    `# Managed by Mandalore. Edit freely; schema is validated on load.\n` +
      yaml,
    'utf8',
  );
}
