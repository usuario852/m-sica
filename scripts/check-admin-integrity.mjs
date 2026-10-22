import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const reviews = readFileSync(new URL('../src/lib/domain/reviews.ts', import.meta.url), 'utf8');
const orphan = reviews.slice(reviews.indexOf('export async function assignOrphanReview'));
const reassign = reviews.slice(reviews.indexOf('export async function reassignReview'), reviews.indexOf('export async function assignOrphanReview'));
const reveal = readFileSync(new URL('../src/lib/domain/reveal.ts', import.meta.url), 'utf8');
const groups = readFileSync(new URL('../src/lib/domain/groups.ts', import.meta.url), 'utf8');
const authTests = readFileSync(new URL('../tests/auth.test.ts', import.meta.url), 'utf8');
const exceptions = reveal.slice(reveal.indexOf('export async function grantException'), reveal.indexOf('/**\n * Revelación:'));
const checks = [
  ['El ciclo se bloquea al asignar una reseña huérfana', /FROM cycles WHERE id=\$1 FOR UPDATE/.test(orphan)],
  ['Solo acepta ciclos en escucha o revelados', /c\[0\]\.status !== "listening" && c\[0\]\.status !== "revealed"/.test(orphan)],
  ['La asignación posterior se marca tardía', /hasRevealEvent = c\[0\]\.status === "revealed"/.test(orphan)],
  ['La asignación registra una revisión', /INSERT INTO review_revisions/.test(orphan)],
  ['La asignación invalida caché de IA', /DELETE FROM ai_outputs/.test(orphan)],
  ['La reasignación mueve historial de revisiones', /UPDATE review_revisions SET user_id=\$3/.test(reassign)],
  ['La reasignación impide cambiar la historia revelada', /c\[0\]\.status === "revealed"/.test(reassign)],
  ['Conceder excepción bloquea el ciclo dentro de transacción', /db\.tx\(async \(t\) => \{[\s\S]*?FROM cycles WHERE id=\$1 FOR UPDATE/.test(exceptions)],
  ['Motivo idéntico no duplica notificación', /existing\[0\]\.reason === normalizedReason/.test(exceptions)],
  ['Cambio de motivo usa auditoría específica', /exception_updated/.test(exceptions)],
  ['Revocación bloquea el ciclo dentro de transacción', /export async function revokeException[\s\S]*?db\.tx\(async \(t\) => \{[\s\S]*?FROM cycles WHERE id=\$1 FOR UPDATE/.test(reveal)],
  ['Revocación inexistente no genera auditoría', /if \(!deleted\[0\]\) return \{ changed: false \}/.test(exceptions)],
  ['Aprobación de miembros bloquea grupo dentro de transacción', /export async function decideJoin[\s\S]*?db\.tx\(async \(t\) => \{[\s\S]*?FROM groups WHERE id=\$1 FOR UPDATE[\s\S]*?requireOwner\(t, ownerId, groupId\)/.test(groups)],
  ['Límite de integrantes se valida tras bloquear grupo', /MAX_ACTIVE_GROUP_MEMBERS = 15/.test(groups) && /count\(\*\)::int AS count FROM memberships WHERE group_id=\$1 AND status='active'/.test(groups)],
  ['Hay prueba de regresión para el límite de 15 integrantes', /limita a 15 integrantes activos incluso con aprobaciones sucesivas/.test(authTests)],
];
for (const [title, ok] of checks) { assert.ok(ok, title); console.log('OK:', title); }
console.log(`Comprobaciones: ${checks.length}/${checks.length}`);
