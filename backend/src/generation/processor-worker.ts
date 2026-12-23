export const WORKER_SOURCE = `
const { parentPort, workerData } = require('node:worker_threads');
const vm = require('node:vm');

function hydrate(node) {
  const attributes = node.attributes || {};
  const hydrated = {
    name: node.name,
    textContent: node.textContent,
    attributes,
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attributes, name) ? attributes[name] : null;
    },
    children: node.children.map(hydrate),
    getElementsByTagName(tag) {
      const found = [];
      const visit = (current) => {
        for (const child of current.children) {
          if (child.name === tag) found.push(child);
          visit(child);
        }
      };
      visit(this);
      return found;
    },
  };
  if (Object.prototype.hasOwnProperty.call(attributes, 'href')) {
    hydrated.href = { baseVal: attributes.href };
  }
  hydrated.root = hydrated;
  return hydrated;
}

function stringify(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

try {
  const sandbox = Object.create(null);
  sandbox.Object = Object;
  sandbox.Array = Array;
  sandbox.String = String;
  sandbox.Number = Number;
  sandbox.Boolean = Boolean;
  sandbox.Math = Math;
  sandbox.JSON = JSON;
  sandbox.Date = Date;
  sandbox.process = undefined;
  sandbox.require = undefined;
  sandbox.fetch = undefined;
  sandbox.Buffer = undefined;
  sandbox.console = undefined;
  sandbox.globalThis = undefined;
  sandbox.datasources = {};
  for (const key of Object.keys(workerData.sources)) {
    sandbox.datasources[key] = hydrate(workerData.sources[key]);
  }

  const context = vm.createContext(sandbox, {
    codeGeneration: { strings: true, wasm: false },
  });
  const errors = [];
  let variables = {};
  let codeFailed = false;

  try {
    vm.runInContext(workerData.code, context, { timeout: 800 });
    if (workerData.names.length > 0) {
      variables = vm.runInContext('({' + workerData.names.join(',') + '})', context, { timeout: 800 });
    }
  } catch (error) {
    codeFailed = true;
    errors.push('code: ' + String(error));
  }

  const values = Object.assign({}, workerData.values);
  for (const name of workerData.names) {
    if (name in variables) sandbox[name] = variables[name];
  }

  for (const [name, expression] of Object.entries(workerData.expressions)) {
    if (codeFailed) break;
    if (!workerData.expressionMode[name]) continue;
    const source = String(expression).trim();
    if (!source) continue;
    try {
      values[name] = stringify(vm.runInContext('(' + source + ')', context, { timeout: 800 }));
    } catch (error) {
      errors.push(name + ': ' + String(error));
      values[name] = workerData.values[name] ?? '';
    }
  }

  parentPort.postMessage({ values, errors });
} catch (error) {
  parentPort.postMessage({
    values: workerData.values,
    errors: ['worker: ' + String(error)],
  });
}
`;
