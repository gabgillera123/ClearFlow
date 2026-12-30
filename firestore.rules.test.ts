import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static & invariant security verification suite for ClearFlow Firestore rules.
 * Verifies all 12 Dirty Dozen security controls exist in firestore.rules and match firebase-blueprint.json.
 */
const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules exists and starts with rules_version = 2 and global default-deny safety net', () => {
  assert.ok(fs.existsSync(rulesPath), 'firestore.rules must exist');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('Dirty Dozen #1-#3: Auth, owner isolation, PII protection, and email_verified enforcement', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*allow list:\s*if false;/);
  assert.doesNotMatch(rules, /allow read:\s*if isSignedIn\(\);/);
  assert.doesNotMatch(rules, /allow list:\s*if isSignedIn\(\);/);
});

test('Dirty Dozen #4-#9: Identity binding, hasOnly shadow-field blocks, isValidId, and bounded values', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /function isValidId\(id\)/);
  assert.match(rules, /function isValidUserProfile\(data, userId\)/);
  assert.match(rules, /function isValidTransaction\(data, userId\)/);
  assert.match(rules, /function isValidBudget\(data, userId\)/);
  assert.match(rules, /function isValidSavingsGoal\(data, userId\)/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rules, /data\.amount\s*>\s*0/);
  assert.match(rules, /data\.limitAmount\s*>\s*0/);
});

test('Dirty Dozen #10-#12: Immutable createdAt, server request.time, and parent existence check', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
  assert.match(rules, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/);
});

test('Blueprint synchronization: every collection path in firebase-blueprint.json has a match block', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));
  assert.ok(blueprint.firestore['/users/{userId}']);
  assert.ok(blueprint.firestore['/users/{userId}/transactions/{transactionId}']);
  assert.ok(blueprint.firestore['/users/{userId}/budgets/{budgetId}']);
  assert.ok(blueprint.firestore['/users/{userId}/savingsGoals/{goalId}']);

  assert.match(rules, /match \/users\/\{userId\}/);
  assert.match(rules, /match \/transactions\/\{transactionId\}/);
  assert.match(rules, /match \/budgets\/\{budgetId\}/);
  assert.match(rules, /match \/savingsGoals\/\{goalId\}/);
});

test('Pillar 5 Array Guarding: user category catalog and payment methods are strictly bounded and type-checked', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rules, /function isValidCategoryName\(val\)/);
  assert.match(rules, /val\.size\(\)\s*>=\s*1\s*&&\s*val\.size\(\)\s*<=\s*40/);
  assert.match(rules, /function isValidCategoryList\(arr\)/);
  assert.match(rules, /arr\.size\(\)\s*<=\s*30/);
  assert.match(rules, /isValidCategoryName\(arr\[0\]\)/);
  assert.match(rules, /function isValidCategoryCatalog\(cat\)/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(\['categories',\s*'updatedAt'\]\)/);

  assert.match(rules, /function isValidPaymentMethodName\(val\)/);
  assert.match(rules, /function isValidPaymentMethodList\(arr\)/);
  assert.match(rules, /arr\.size\(\)\s*<=\s*20/);
  assert.match(rules, /isValidPaymentMethodName\(arr\[0\]\)/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(\['paymentMethods',\s*'updatedAt'\]\)/);
  assert.match(rules, /!\('paymentMethod' in data\) \|\| isValidPaymentMethodName\(data\.paymentMethod\)/);
});
