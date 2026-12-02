import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import ts from 'typescript';

const SCRIPT_PATH = fileURLToPath(import.meta.url);
const API_ROOT = resolve(dirname(SCRIPT_PATH), '..');
const PRISMA_ROOT = join(API_ROOT, 'prisma');
const REPO_ROOT = resolve(API_ROOT, '../..');
const PRISMA_MUTATIONS = new Set(['create', 'createMany', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany']);
const RAW_SQL_METHODS = new Set(['$executeRaw', '$executeRawUnsafe', '$queryRaw', '$queryRawUnsafe']);
const RAW_MUTATION_PATTERN = /\b(?:INSERT\s+INTO|UPDATE\b|DELETE\s+FROM|TRUNCATE\b|MERGE\s+INTO|ALTER\s+TABLE|DROP\s+TABLE|CREATE\s+(?:UNIQUE\s+)?INDEX|DROP\s+INDEX)\b/i;

function camelToSnake(value) {
  return value.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

function parseList(value) {
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}

function parseModels(schemaText) {
  const models = [];
  const modelNames = new Set([...schemaText.matchAll(/^model\s+(\w+)\s*\{/gm)].map(([, name]) => name));
  for (const match of schemaText.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    const [, modelName, body] = match;
    const table = body.match(/@@map\("([^"]+)"\)/)?.[1] ?? modelName;
    const schema = body.match(/@@schema\("([^"]+)"\)/)?.[1] ?? null;
    const fields = new Map();
    const relations = [];
    const relationFields = [];

    for (const line of body.split(/\r?\n/)) {
      const scalar = line.match(/^\s{2}(\w+)\s+(?:String|Int|BigInt|Float|Boolean|DateTime|Json|Decimal|Bytes)(?:\?)?(?:\[\])?\b/);
      if (scalar) fields.set(scalar[1], line.match(/@map\("([^"]+)"\)/)?.[1] ?? camelToSnake(scalar[1]));

      const relationField = line.match(/^\s{2}(\w+)\s+(\w+)(?:\[\])?\??(?:\s+@relation\((.*)\))?\s*$/);
      if (relationField && modelNames.has(relationField[2])) {
        const [, fieldName, targetModel, relationDefinition = ''] = relationField;
        relationFields.push({ fieldName, targetModel });
        const localFields = relationDefinition.match(/\bfields\s*:\s*\[([^\]]*)\]/)?.[1];
        const targetFields = relationDefinition.match(/\breferences\s*:\s*\[([^\]]*)\]/)?.[1];
        if (localFields && targetFields) {
          relations.push({
            fieldName,
            targetModel,
            fields: parseList(localFields.replace(/[\[\]]/g, '')),
            references: parseList(targetFields.replace(/[\[\]]/g, '')),
          });
        }
      }
    }

    models.push({ modelName, table, schema, fields, relations, relationFields });
  }
  return models;
}

function parseReferencedColumns(definition) {
  const match = definition.match(/\bREFERENCES\s+(?:"([^"]+)"|([a-z_][a-z0-9_]*))\.(?:"([^"]+)"|([a-z_][a-z0-9_]*))\s*\(([^)]+)\)/i);
  if (!match) return null;
  return {
    schema: (match[1] ?? match[2]).toLowerCase(),
    table: (match[3] ?? match[4]).toLowerCase(),
    columns: parseList(match[5].replaceAll('"', '')).map((column) => column.toLowerCase()),
  };
}

function fkSignature({ sourceSchema, sourceTable, sourceColumns, targetSchema, targetTable, targetColumns }) {
  return `${sourceSchema}.${sourceTable}(${sourceColumns.join(',')})->${targetSchema}.${targetTable}(${targetColumns.join(',')})`;
}

export function validateDomainPersistence({ ownershipManifest, schemaText }) {
  const errors = [];
  const models = parseModels(schemaText);
  const manifestOwnership = Array.isArray(ownershipManifest.ownership) ? ownershipManifest.ownership : [];
  const ownerByTable = new Map();
  const domainSchemaByDomain = new Map();
  const domainBySchema = new Map();

  for (const entry of ownershipManifest.summary?.domains ?? []) {
    if (!entry.domain || !entry.schema) {
      errors.push('ownership manifest contains a domain without a name or schema');
      continue;
    }
    if (domainSchemaByDomain.has(entry.domain)) errors.push(`ownership manifest has duplicate schema entries for domain ${entry.domain}`);
    domainSchemaByDomain.set(entry.domain, entry.schema);
    const existingDomain = domainBySchema.get(entry.schema);
    if (existingDomain && existingDomain !== entry.domain) {
      errors.push(`schema ${entry.schema} is assigned to multiple domains (${existingDomain}, ${entry.domain})`);
    }
    domainBySchema.set(entry.schema, entry.domain);
  }

  if (ownershipManifest.summary?.totalTables !== undefined && ownershipManifest.summary.totalTables !== manifestOwnership.length) {
    errors.push(`ownership manifest totalTables ${ownershipManifest.summary.totalTables} does not match ${manifestOwnership.length} ownership rows`);
  }
  if (ownershipManifest.summary?.schemas !== undefined && ownershipManifest.summary.schemas !== domainSchemaByDomain.size) {
    errors.push(`ownership manifest schemas ${ownershipManifest.summary.schemas} does not match ${domainSchemaByDomain.size} domains`);
  }

  const modelOwners = new Map();
  for (const entry of manifestOwnership) {
    if (!entry.model || !entry.schema || !entry.table || !entry.domain) {
      errors.push('ownership manifest row is missing model, schema, table, or domain identity');
      continue;
    }
    if (modelOwners.has(entry.model)) errors.push(`Prisma model ${entry.model} has more than one ownership manifest row`);
    modelOwners.set(entry.model, entry);
    if (!domainSchemaByDomain.has(entry.domain)) {
      errors.push(`ownership manifest model ${entry.model} uses unknown owner domain ${entry.domain}`);
    } else if (domainSchemaByDomain.get(entry.domain) !== entry.schema) {
      errors.push(`ownership manifest model ${entry.model} schema ${entry.schema} differs from ${entry.domain} domain schema ${domainSchemaByDomain.get(entry.domain)}`);
    }
    const key = `${entry.schema}.${entry.table}`;
    if (ownerByTable.has(key)) errors.push(`duplicate ownership manifest entry for ${key}`);
    ownerByTable.set(key, entry);
  }

  const modelNames = new Set();
  const modelTables = new Set();
  for (const model of models) {
    const key = `${model.schema}.${model.table}`;
    if (modelNames.has(model.modelName)) errors.push(`duplicate Prisma model name ${model.modelName}`);
    modelNames.add(model.modelName);
    if (modelTables.has(key)) errors.push(`duplicate Prisma model mapping for ${key}`);
    modelTables.add(key);
    if (!ownerByTable.has(key)) errors.push(`Prisma model ${model.modelName} maps to unowned table ${key}`);
  }
  for (const key of ownerByTable.keys()) {
    if (!modelTables.has(key)) errors.push(`ownership manifest table ${key} has no Prisma model`);
  }

  const expectedForeignKeys = new Set();
  const foreignKeyNames = new Set();
  for (const fk of Array.isArray(ownershipManifest.foreignKeys) ? ownershipManifest.foreignKeys : []) {
    const target = parseReferencedColumns(fk.definition);
    if (!target) {
      errors.push(`could not parse target columns for manifest foreign key ${fk.name}`);
      continue;
    }
    const foreignKeyName = `${fk.schema}.${fk.table}.${fk.name}`;
    if (foreignKeyNames.has(foreignKeyName)) errors.push(`duplicate physical foreign key entry ${foreignKeyName}`);
    foreignKeyNames.add(foreignKeyName);
    const sourceOwner = ownerByTable.get(`${fk.schema}.${fk.table}`);
    const targetOwner = ownerByTable.get(`${target.schema}.${target.table}`);
    if (!sourceOwner) errors.push(`foreign key ${fk.name} has no source owner mapping`);
    if (!targetOwner) errors.push(`foreign key ${fk.name} has no target owner mapping`);
    if (sourceOwner && sourceOwner.domain !== fk.domain) errors.push(`foreign key ${fk.name} owner differs from ownership manifest`);
    if (sourceOwner && targetOwner && sourceOwner.domain !== targetOwner.domain) {
      errors.push(`foreign key ${fk.name} crosses domains (${sourceOwner.domain} -> ${targetOwner.domain})`);
    }
    const signature = fkSignature({
      sourceSchema: fk.schema, sourceTable: fk.table, sourceColumns: fk.columns,
      targetSchema: target.schema, targetTable: target.table, targetColumns: target.columns,
    });
    if (expectedForeignKeys.has(signature)) errors.push(`duplicate physical foreign key signature ${signature}`);
    expectedForeignKeys.add(signature);
  }
  if (ownershipManifest.summary?.sameDomainFks !== undefined && ownershipManifest.summary.sameDomainFks !== expectedForeignKeys.size) {
    errors.push(`ownership manifest sameDomainFks ${ownershipManifest.summary.sameDomainFks} does not match ${expectedForeignKeys.size} foreign keys`);
  }

  const actualForeignKeys = new Map();
  let crossDomainForeignKeys = 0;
  for (const model of models) {
    const sourceOwner = ownerByTable.get(`${model.schema}.${model.table}`);
    for (const relation of model.relations) {
      const targetModel = models.find(({ modelName }) => modelName === relation.targetModel);
      if (!targetModel) {
        errors.push(`Prisma relation ${model.modelName}.${relation.fieldName} targets missing model ${relation.targetModel}`);
        continue;
      }
      const targetOwner = ownerByTable.get(`${targetModel.schema}.${targetModel.table}`);
      if (!sourceOwner || !targetOwner) {
        errors.push(`Prisma relation ${model.modelName}.${relation.fieldName} has an unowned endpoint`);
        continue;
      }
      if (sourceOwner.domain !== targetOwner.domain) {
        crossDomainForeignKeys += 1;
        errors.push(`domain schema contains cross-domain Prisma relation ${model.modelName}.${relation.fieldName}`);
      }
      const signature = fkSignature({
        sourceSchema: model.schema, sourceTable: model.table,
        sourceColumns: relation.fields.map((field) => model.fields.get(field) ?? camelToSnake(field)),
        targetSchema: targetModel.schema, targetTable: targetModel.table,
        targetColumns: relation.references.map((field) => targetModel.fields.get(field) ?? camelToSnake(field)),
      });
      actualForeignKeys.set(signature, (actualForeignKeys.get(signature) ?? 0) + 1);
    }
  }
  for (const [signature, count] of actualForeignKeys) {
    if (count > 1) errors.push(`duplicate Prisma relation signature ${signature}`);
    if (!expectedForeignKeys.has(signature)) errors.push(`Prisma relation is not classified in the ownership manifest: ${signature}`);
  }
  for (const signature of expectedForeignKeys) {
    if (!actualForeignKeys.has(signature)) errors.push(`manifest foreign key is missing from Prisma relations: ${signature}`);
  }

  return { errors, summary: { models: models.length, foreignKeys: actualForeignKeys.size, crossDomainForeignKeys } };
}

function propertyName(node) {
  if (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) return node.text;
  return null;
}

function modelDelegateName(modelName) {
  return modelName.length === 0
    ? modelName
    : modelName[0].toLowerCase() + modelName.slice(1);
}

function moduleDomain(filePath) {
  return filePath.replaceAll('\\', '/').match(/^apps\/api\/src\/modules\/([^/]+)\//)?.[1] ?? null;
}

function staticSqlText(node) {
  if (ts.isStringLiteralLike(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isParenthesizedExpression(node)) return staticSqlText(node.expression);
  if (ts.isTaggedTemplateExpression(node)) return staticSqlText(node.template);
  if (ts.isTemplateExpression(node)) {
    return node.head.text + node.templateSpans.map(({ literal }) => literal.text).join('');
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = staticSqlText(node.left);
    const right = staticSqlText(node.right);
    return left === null || right === null ? null : `${left} ${right}`;
  }
  if (ts.isCallExpression(node)) {
    const parts = node.arguments.map(staticSqlText);
    return parts.some((part) => part === null) ? null : parts.join(' ');
  }
  return null;
}

function parseSqlIdentifier(value) {
  const match = value.trim().match(/^(?:(?:"([^"]+)"|([a-z_][a-z0-9_$]*))\s*\.\s*)?(?:"([^"]+)"|([a-z_][a-z0-9_$]*))/i);
  if (!match) return null;
  return {
    schema: (match[1] ?? match[2] ?? '').toLowerCase() || null,
    table: (match[3] ?? match[4]).toLowerCase(),
  };
}

function rawSqlTargets(sql) {
  const cleanSql = sql
    .replace(/--[^\r\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\bFOR\s+(?:NO\s+KEY\s+)?UPDATE\b/gi, 'FOR ROW LOCK')
    .replace(/\bDO\s+UPDATE\s+SET\b/gi, 'DO NOTHING')
    .replace(/\bON\s+CONFLICT\b[^;]*?\bDO\s+UPDATE\b/gi, (clause) =>
      clause.replace(/\bDO\s+UPDATE\b/gi, 'DO NOTHING'));
  const identifier = '(?:"[^"]+"|[a-z_][a-z0-9_$]*)';
  const relation = `((?:${identifier}\\s*\\.\\s*)?${identifier})`;
  const patterns = [
    new RegExp(`\\bINSERT\\s+INTO\\s+(?:ONLY\\s+)?${relation}`, 'gi'),
    new RegExp(`\\bUPDATE\\s+(?:ONLY\\s+)?${relation}`, 'gi'),
    new RegExp(`\\bDELETE\\s+FROM\\s+(?:ONLY\\s+)?${relation}`, 'gi'),
    new RegExp(`\\bTRUNCATE(?:\\s+TABLE)?\\s+(?:ONLY\\s+)?${relation}`, 'gi'),
    new RegExp(`\\bMERGE\\s+INTO\\s+(?:ONLY\\s+)?${relation}`, 'gi'),
    new RegExp(`\\bALTER\\s+TABLE\\s+(?:ONLY\\s+)?${relation}`, 'gi'),
    new RegExp(`\\bDROP\\s+TABLE\\s+(?:IF\\s+EXISTS\\s+)?${relation}`, 'gi'),
    new RegExp(`\\bCREATE\\s+(?:UNIQUE\\s+)?INDEX\\s+(?:CONCURRENTLY\\s+)?(?:IF\\s+NOT\\s+EXISTS\\s+)?${identifier}\\s+ON\\s+(?:ONLY\\s+)?${relation}`, 'gi'),
  ];
  return patterns.flatMap((pattern) => [...cleanSql.matchAll(pattern)].map((match) =>
    parseSqlIdentifier(match[1])));
}

function containsRawMutation(sql) {
  const comparable = sql
    .replace(/--[^\r\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\bFOR\s+(?:NO\s+KEY\s+)?UPDATE\b/gi, 'FOR ROW LOCK');
  return RAW_MUTATION_PATTERN.test(comparable);
}

function propertyAssignments(object) {
  if (!ts.isObjectLiteralExpression(object)) return [];
  return object.properties.filter(ts.isPropertyAssignment);
}

function relationCommands(value) {
  const supported = new Set(['create', 'connect', 'connectOrCreate', 'upsert', 'update', 'updateMany', 'delete', 'deleteMany', 'disconnect', 'set']);
  return propertyAssignments(value)
    .map((property) => propertyName(property.name))
    .filter((name) => supported.has(name));
}

export function validatePrivateWrites({ ownershipManifest, schemaText, sourceFiles }) {
  const errors = [];
  const models = parseModels(schemaText);
  const entries = ownershipManifest.ownership ?? [];
  const ownersByTable = new Map(entries.map((entry) => [
    `${entry.schema}.${entry.table}`,
    entry,
  ]));
  const modelByName = new Map(models.map((model) => [model.modelName, model]));
  const modelByDelegate = new Map();
  for (const model of models) {
    const owner = ownersByTable.get(`${model.schema}.${model.table}`);
    if (owner) modelByDelegate.set(modelDelegateName(model.modelName), { model, owner });
  }

  const addViolation = ({ file, kind, model, operation, sourceDomain, targetDomain, detail }) => {
    errors.push({
      file,
      kind,
      model,
      operation,
      sourceDomain,
      targetDomain,
      ...(detail ? { detail } : {}),
      message: `${file}: ${kind} ${operation} on ${model} writes ${targetDomain ?? 'an unowned table'} from ${sourceDomain ?? 'outside an owning context'}${detail ? ` (${detail})` : ''}`,
    });
  };

  const isOwnedWrite = (file, owner, model, operation, kind) => {
    const sourceDomain = moduleDomain(file);
    if (sourceDomain === owner.domain) return true;
    addViolation({ file, kind, model, operation, sourceDomain, targetDomain: owner.domain });
    return false;
  };

  const inspectNestedWrites = (file, parentModelInfo, input) => {
    const visit = (node, modelInfo) => {
      if (!ts.isObjectLiteralExpression(node)) return;
      for (const property of propertyAssignments(node)) {
        const field = propertyName(property.name);
        const relation = modelInfo.model.relationFields.find(({ fieldName }) => fieldName === field);
        if (!relation) continue;
        const targetModel = modelByName.get(relation.targetModel);
        const targetOwner = targetModel && ownersByTable.get(`${targetModel.schema}.${targetModel.table}`);
        const commands = relationCommands(property.initializer);
        if (!targetModel || !targetOwner) {
          addViolation({
            file,
            kind: 'nested Prisma relation write',
            model: relation.targetModel,
            operation: commands.join(',') || field,
            sourceDomain: moduleDomain(file),
            targetDomain: targetOwner?.domain ?? null,
            detail: 'relation target is not owned in the selected catalog',
          });
          continue;
        }
        if (commands.length > 0 && modelInfo.owner.domain !== targetOwner.domain) {
          addViolation({
            file,
            kind: 'nested Prisma relation write',
            model: relation.targetModel,
            operation: commands.join(','),
            sourceDomain: modelInfo.owner.domain,
            targetDomain: targetOwner.domain,
            detail: `parent model ${modelInfo.model.modelName} is owned by ${modelInfo.owner.domain}`,
          });
        }
        visit(property.initializer, { model: targetModel, owner: targetOwner });
      }
    };

    if (!ts.isObjectLiteralExpression(input)) return;
    for (const property of propertyAssignments(input)) {
      if (!['data', 'create', 'update'].includes(propertyName(property.name))) continue;
      visit(property.initializer, parentModelInfo);
    }
  };

  const inspectRawSql = (file, method, expression) => {
    const sql = staticSqlText(expression);
    if (sql === null) {
      addViolation({
        file,
        kind: 'raw SQL write',
        model: '(unclassified)',
        operation: method,
        sourceDomain: moduleDomain(file),
        targetDomain: null,
        detail: 'SQL text is dynamic and cannot be checked against table owners',
      });
      return;
    }
    if (!containsRawMutation(sql)) return;
    const targets = rawSqlTargets(sql);
    if (targets.length === 0 || targets.some((target) => !target?.schema)) {
      addViolation({
        file,
        kind: 'raw SQL write',
        model: '(unclassified)',
        operation: method,
        sourceDomain: moduleDomain(file),
        targetDomain: null,
        detail: 'mutating SQL must name an owner-mapped schema and table',
      });
      return;
    }
    for (const target of targets) {
      const owner = ownersByTable.get(`${target.schema}.${target.table}`);
      if (!owner) {
        addViolation({
          file,
          kind: 'raw SQL write',
          model: `${target.schema}.${target.table}`,
          operation: method,
          sourceDomain: moduleDomain(file),
          targetDomain: null,
          detail: 'target is not in the selected ownership catalog',
        });
        continue;
      }
      isOwnedWrite(file, owner, `${target.schema}.${target.table}`, method, 'raw SQL write');
    }
  };

  for (const [rawPath, sourceText] of Object.entries(sourceFiles ?? {})) {
    const file = rawPath.replaceAll('\\', '/');
    const sourceDomain = moduleDomain(file);
    if (!sourceDomain || /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(file)) continue;
    const sourceFile = ts.createSourceFile(file, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const visit = (node) => {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const method = propertyName(node.expression.name);
        const receiver = node.expression.expression;
        if (RAW_SQL_METHODS.has(method)) {
          inspectRawSql(file, method, node.arguments[0]);
        } else if (PRISMA_MUTATIONS.has(method) && ts.isPropertyAccessExpression(receiver)) {
          const delegate = propertyName(receiver.name);
          const modelInfo = modelByDelegate.get(delegate);
          if (modelInfo) {
            isOwnedWrite(file, modelInfo.owner, modelInfo.model.modelName, method, 'Prisma write');
            if (node.arguments[0]) inspectNestedWrites(file, modelInfo, node.arguments[0]);
          }
        }
      } else if (ts.isTaggedTemplateExpression(node) && ts.isPropertyAccessExpression(node.tag)) {
        const method = propertyName(node.tag.name);
        if (RAW_SQL_METHODS.has(method)) inspectRawSql(file, method, node.template);
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }

  return errors;
}

export function loadPrivateWriteSources(root = REPO_ROOT) {
  let trackedFiles;
  try {
    trackedFiles = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'apps/api/src/modules'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).split(/\r?\n/).filter(Boolean);
  } catch {
    const moduleRoot = join(root, 'apps/api/src/modules');
    const visit = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return visit(path);
      return entry.isFile() && /\.tsx?$/.test(entry.name) ? [path] : [];
    });
    trackedFiles = visit(moduleRoot).map((path) => path.slice(root.length + 1).replaceAll('\\', '/'));
  }
  const files = [...new Set(trackedFiles)].filter((file) => existsSync(join(root, file)) && /\.tsx?$/.test(file) && !/\.(?:test|spec)\.[cm]?tsx?$/.test(file));
  return Object.fromEntries(files.map((file) => [file, readFileSync(join(root, file), 'utf8')]));
}

export function loadDomainPersistenceInputs(prismaDirectory = PRISMA_ROOT) {
  return {
    ownershipManifest: JSON.parse(readFileSync(join(prismaDirectory, 'domain-ownership.json'), 'utf8')),
    schemaText: readFileSync(join(prismaDirectory, 'schema.prisma'), 'utf8'),
    writePolicy: JSON.parse(readFileSync(join(prismaDirectory, 'domain-write-policy.json'), 'utf8')),
  };
}

export function validateWritePolicy(writePolicy) {
  const errors = [];
  if (writePolicy?.policyVersion !== 1) {
    errors.push('domain write policy must declare supported policyVersion 1');
  }
  if (!Array.isArray(writePolicy?.transitionalWrites)) {
    errors.push('domain write policy transitionalWrites must be an array');
  } else if (writePolicy.transitionalWrites.length > 0) {
    errors.push('domain write policy allows no transitional write exceptions');
  }
  return errors;
}

function main() {
  const unknownArguments = process.argv.slice(2);
  if (unknownArguments.length > 0) {
    console.error(`Unknown argument(s): ${unknownArguments.join(', ')}. The check takes no options.`);
    process.exitCode = 1;
    return;
  }
  const inputs = loadDomainPersistenceInputs();
  const persistence = validateDomainPersistence(inputs);
  const writes = validatePrivateWrites({ ...inputs, sourceFiles: loadPrivateWriteSources() });
  const errors = [
    ...persistence.errors,
    ...validateWritePolicy(inputs.writePolicy),
    ...writes.map(({ message }) => message),
  ];
  if (errors.length > 0) {
    console.error(`Domain persistence check failed (${errors.length} issue(s)):`);
    for (const error of errors) console.error(`- ${error}`);
    process.exitCode = 1;
    return;
  }
  console.log(`Domain persistence check passed (${persistence.summary.models} models; ${persistence.summary.foreignKeys} relations; ${persistence.summary.crossDomainForeignKeys} cross-domain; ${writes.length} private writes).`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === pathToFileURL(SCRIPT_PATH).href) main();
