// Groups and identifiers match main 40484035, Sources/UI/EditorTextTransform.swift.
export const TEXT_TRANSFORM_PREFIX = 'text-transform:';
export const TEXT_TRANSFORM_GROUPS = [
  { id: 'case', sections: [['upperCase', 'lowerCase', 'titleCase'], ['camelCase', 'snakeCase', 'kebabCase', 'constantCase']] },
  { id: 'encoding', sections: [['base64Encode', 'base64Decode'], ['urlEncode', 'urlDecode'], ['htmlEncode', 'htmlDecode'],
    ['unicodeEscape', 'unicodeUnescape'], ['jsonEscape', 'jsonUnescape']] },
  { id: 'lines', sections: [['sortAscending', 'sortDescending', 'reverseLines'],
    ['removeDuplicates', 'removeEmptyLines', 'trimTrailingWhitespace'], ['joinWithCommas']] },
  { id: 'tools', sections: [['timestamp'], ['copyMD5', 'copySHA256'], ['insertUUID']] },
];

const identifiers = { camelCase: 'camelCase', snakeCase: 'snake_case', kebabCase: 'kebab-case', constantCase: 'CONSTANT_CASE' };
export const textTransformLabel = (id, translate) => identifiers[id] ?? translate(`app.text_transform.${id}`);
