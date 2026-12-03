import typescript from '@rollup/plugin-typescript';
import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import terser from '@rollup/plugin-terser';
import { RollupOptions } from 'rollup';

// Read package.json for version
const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

// Copyright banner for dist files (preserved in minified builds with /*! syntax)
const banner = `/*!
 * dino-validation v${pkg.version}
 * ${pkg.homepage}
 *
 * Copyright (c) Jörn Zaefferer (jQuery Validation)
 * Copyright (c) ${new Date().getFullYear()} Adam Smith (dino-validation - vanilla JS port)
 *
 * Released under the MIT License
 * ${pkg.homepage}/blob/main/LICENSE
 */
`;

// Function to get all localization files dynamically
function getLocalizationFiles(locale: string) {
  const localizationDir = './src/localization';
  try {
    const files = readdirSync(localizationDir);
    return files
      .filter((file) => file.endsWith(`${locale}.ts`))
      .map((file) => file.replace('.ts', ''));
  } catch (error) {
    console.warn('No localization files found:', error);
    return [];
  }
}

/**
 * Internal members (TypeScript `private`, or only used inside the core
 * bundle). The minified core shortens these property names; public API
 * names must never be listed. If you add one here, run `npm run test:min`.
 */
const internalProperties = [
  // Validator
  'abortRequest',
  'addedNoValidate',
  'asyncResults',
  'endRequest',
  'eventManager',
  'finishRequest',
  'formSubmitted',
  'heldSubmitter',
  'holdSubmit',
  'notifySettled',
  'pending',
  'resumeSubmit',
  'retryFailedRequests',
  'reuseFailed',
  'settleWaiters',
  'startRequest',
  'withCachedResults',
  // FormEventManager
  'attachEventHandlers',
  'boundEventHandlers',
  'createDelegate',
  'detachEventHandlers',
  'focusInvalidCallback',
  'handleSubmitForm',
  'holdSubmitCallback',
  'isCustomEvent',
  'isElementInForm',
  'onFocusIn',
  'onFocusOut',
  'onKeyUp',
  'onSubmit',
  'shouldIgnoreElement',
  'submitButton',
  'triggerInvalidForm',
  'validateCallback',
  // ObjectStore
  '_store',
];

/** Minifier for the .min.js builds: also drops console warnings. */
function minify(mangleInternals = false) {
  return terser({
    compress: { pure_funcs: ['console.warn'] },
    mangle: mangleInternals
      ? {
          properties: {
            regex: new RegExp(`^(${internalProperties.join('|')})$`),
          },
        }
      : true,
  });
}

function coreBuilds(): RollupOptions[] {
  return [
    // DV Core: UMD
    {
      input: './src/index.ts',
      output: {
        dir: 'dist',
        entryFileNames: 'dv.js',
        format: 'umd',
        name: 'dv',
        banner,
        sourcemap: true,
        exports: 'named',
      },
      plugins: [
        typescript({
          tsconfig: './tsconfig.build.json',
          compilerOptions: { outDir: 'dist', declaration: false },
        }),
      ],
    },
    // DV Core: UMD Minified
    {
      input: './src/index.ts',
      output: {
        dir: 'dist',
        entryFileNames: 'dv.min.js',
        format: 'umd',
        name: 'dv',
        banner,
        sourcemap: true,
        exports: 'named',
      },
      plugins: [
        typescript({
          tsconfig: './tsconfig.build.json',
          compilerOptions: { outDir: 'dist', declaration: false },
        }),
        minify(true),
      ],
    },
    // DV Core: ESM
    {
      input: './src/index.ts',
      output: {
        dir: 'dist',
        entryFileNames: 'dv.esm.js',
        format: 'esm',
        banner,
        sourcemap: true,
      },
      plugins: [
        typescript({
          tsconfig: './tsconfig.build.json',
          compilerOptions: {
            outDir: 'dist',
            declaration: true,
            declarationDir: 'dist/types',
            declarationMap: true,
          },
        }),
      ],
    },
  ];
}

// Unobtrusive validation (data-val-* attributes from ASP.NET):
// a separate file that uses the core build loaded before it
function unobtrusiveBuilds(): RollupOptions[] {
  const core = resolve('./src/index.ts');
  const external = (id: string) => id === core;
  const unobtrusiveBanner = `/*!
 * dino-validation v${pkg.version}: unobtrusive validation
 * ${pkg.homepage}
 *
 * Copyright (c) ${new Date().getFullYear()} Adam Smith (dino-validation)
 * Released under the MIT License
 * ${pkg.homepage}/blob/main/LICENSE
 *
 * Ported from jquery-validation-unobtrusive
 * Copyright (c) .NET Foundation and Contributors
 * Released under the MIT License
 * ${pkg.homepage}/blob/main/THIRD_PARTY_NOTICES.md
 */
`;

  const umd = (minified: boolean): RollupOptions => ({
    input: './src/unobtrusive.ts',
    external,
    output: {
      dir: 'dist',
      entryFileNames: minified ? 'dv.unobtrusive.min.js' : 'dv.unobtrusive.js',
      format: 'umd',
      // attaches to the existing global: window.dv.unobtrusive
      name: 'dv.unobtrusive',
      banner: unobtrusiveBanner,
      sourcemap: true,
      exports: 'named',
      globals: { [core]: 'dv' },
      paths: { [core]: './dv.js' },
    },
    plugins: [
      typescript({
        tsconfig: './tsconfig.build.json',
        compilerOptions: { outDir: 'dist', declaration: false },
      }),
      ...(minified ? [minify()] : []),
    ],
  });

  return [
    umd(false),
    umd(true),
    {
      input: './src/unobtrusive.ts',
      external,
      output: {
        dir: 'dist',
        entryFileNames: 'dv.unobtrusive.esm.js',
        format: 'esm',
        banner: unobtrusiveBanner,
        sourcemap: true,
        paths: { [core]: './dv.esm.js' },
      },
      plugins: [
        typescript({
          tsconfig: './tsconfig.build.json',
          compilerOptions: {
            outDir: 'dist',
            declaration: true,
            declarationDir: 'dist/types',
            declarationMap: true,
          },
        }),
      ],
    },
  ];
}

// Generate build configurations for all localization files
function localizationBuilds(locale = ''): RollupOptions[] {
  const localizationFiles = getLocalizationFiles(locale);
  const builds: RollupOptions[] = [];

  localizationFiles.forEach((fileName) => {
    // UMD Build
    builds.push({
      input: `./src/localization/${fileName}.ts`,
      output: {
        dir: 'dist',
        entryFileNames: `localization/${fileName}.js`,
        format: 'umd',
        name: 'dv',
        banner,
        sourcemap: true,
        exports: 'named',
        globals: {
          '..': 'dv',
          [resolve('./src')]: 'dv',
        },
      },
      external: ['..', resolve('./src')],
      plugins: [
        typescript({
          tsconfig: './tsconfig.build.json',
          compilerOptions: { outDir: 'dist', declaration: false },
        }),
      ],
    });

    // UMD Build (minified)
    builds.push({
      input: `./src/localization/${fileName}.ts`,
      output: {
        dir: 'dist',
        entryFileNames: `localization/${fileName}.min.js`,
        format: 'umd',
        name: 'dv',
        banner,
        sourcemap: true,
        exports: 'named',
        globals: {
          '..': 'dv',
          [resolve('./src')]: 'dv',
        },
      },
      external: ['..', resolve('./src')],
      plugins: [
        typescript({
          tsconfig: './tsconfig.build.json',
          compilerOptions: { outDir: 'dist', declaration: false },
        }),
        terser(),
      ],
    });

    // ESM Build
    builds.push({
      input: `./src/localization/${fileName}.ts`,
      output: {
        dir: 'dist',
        entryFileNames: `localization/${fileName}.esm.js`,
        format: 'esm',
        banner,
        sourcemap: true,
      },
      external: ['..'],
      plugins: [
        typescript({
          tsconfig: './tsconfig.build.json',
          compilerOptions: {
            outDir: 'dist',
            declaration: true,
            declarationDir: 'dist/types',
            declarationMap: true,
          },
        }),
      ],
    });
  });

  return builds;
}

function testLibBuild(): RollupOptions {
  // Test Helpers: JS UMD (not dist)
  return {
    input: './tests/lib/index.ts',
    output: {
      dir: 'tests/lib',
      entryFileNames: 'dv-test-lib.js',
      format: 'umd',
      name: 'dv_testLib',
      sourcemap: true,
      exports: 'named',
    },
    plugins: [
      typescript({
        compilerOptions: {
          outDir: 'tests/lib',
          declaration: false,
        },
      }),
    ],
  };
}

const builds: RollupOptions[] = [];

const buildMode = process.env.BUILD_MODE?.trim()?.toLowerCase() ?? '';

switch (buildMode) {
  case '': // npm run build - same as npm run build:ci
  case 'ci': {
    // CI BUILD: we build the minimum necessary to run the tests
    console.log('DV: RUNNING CI BUILD');
    builds.push(
      ...coreBuilds(),
      ...unobtrusiveBuilds(),
      ...localizationBuilds('fr'),
      testLibBuild(),
    );
    break;
  }
  case 'release': {
    // RELEASE BUILD: build everything except the test lib
    console.log('DV: RUNNING RELEASE BUILD');
    builds.push(
      ...coreBuilds(),
      ...unobtrusiveBuilds(),
      ...localizationBuilds(),
    );
    break;
  }
  case 'full': {
    // FULL BUILD: all builds included
    console.log('DV: RUNNING FULL BUILD');
    builds.push(
      ...coreBuilds(),
      ...unobtrusiveBuilds(),
      ...localizationBuilds(),
      testLibBuild(),
    );
    break;
  }
  default: {
    // UNKNOWN BUILD MODE
    console.error('DV: UNKNOWN BUILD MODE, failed to execute build');
    break;
  }
}

export default [...builds];
