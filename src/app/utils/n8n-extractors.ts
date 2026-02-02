export const EXTRACTORS_TEMPLATE: any = {
  nodes: [
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "041bc8bd-8699-45d7-b4fb-2952745a5079",
              "leftValue": "={{$binary}}",
              "rightValue": "",
              "operator": {
                "type": "object",
                "operation": "notEmpty",
                "singleValue": true
              }
            }
          ],
          "combinator": "and"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        912,
        -32
      ],
      "name": "If",
      "id": "fc3c233b-5ed5-4c56-96e7-75cdd363b468"
    },
    {
      "parameters": {
        "jsCode": "// Run Once for All Items — reconstrucción de binary por cada item entrante\nconst itemsIn = $input.all(); // array de items entrantes\nconst out = [];\n\n// Helper para detectar y reconstruir base64 de un objeto binary candidato\nfunction extractBase64FromBinaryObj(bObj, itemJson) {\n  if (!bObj) return null;\n\n  // 1) bObj.data string (Gmail/HTTP)\n  if (typeof bObj.data === 'string' && bObj.data.trim()) {\n    return bObj.data.trim();\n  }\n\n  // 2) bObj.data.data (Drive)\n  if (typeof bObj.data?.data === 'string' && bObj.data.data.trim()) {\n    return bObj.data.data.trim();\n  }\n\n  // 3) campos alternativos\n  if (typeof bObj.base64 === 'string' && bObj.base64.trim()) {\n    return bObj.base64.trim();\n  }\n  if (typeof bObj.attachment === 'string' && bObj.attachment.trim()) {\n    return bObj.attachment.trim();\n  }\n\n  // 4) array de bytes serializado { type: 'Buffer', data: [...] }\n  if (bObj.data && bObj.data.type === 'Buffer' && Array.isArray(bObj.data.data) && bObj.data.data.length) {\n    try {\n      return Buffer.from(bObj.data.data).toString('base64');\n    } catch (e) {}\n  }\n\n  // 5) array de bytes directo\n  if (Array.isArray(bObj.data) && bObj.data.length) {\n    try {\n      return Buffer.from(bObj.data).toString('base64');\n    } catch (e) {}\n  }\n\n  // 6) si no hay base64 en binary, intentar tomar texto bruto del json (rawData / data)\n  if (itemJson) {\n    if (typeof itemJson.rawData === 'string' && itemJson.rawData.length) {\n      try { return Buffer.from(itemJson.rawData, 'utf8').toString('base64'); } catch (e) {}\n    }\n    if (typeof itemJson.data === 'string' && itemJson.data.length) {\n      try { return Buffer.from(itemJson.data, 'utf8').toString('base64'); } catch (e) {}\n    }\n  }\n\n  return null;\n}\n\n// Recorremos cada item entrante\nfor (const it of itemsIn) {\n  const meta = it.json || {};\n  const itemJson = it.json || {};\n  const itemBinary = it.binary || {};\n  const binaryKeys = Object.keys(itemBinary);\n\n  // extremo: obtener fileName inicial (de binary o json)\n  const firstBinaryKey = binaryKeys[0];\n  const binCandidate = firstBinaryKey ? itemBinary[firstBinaryKey] : null;\n  const fileNameFromBinary = binCandidate?.fileName || binCandidate?.fileName || null;\n  const fileNameFromJson = (itemJson.fileName || itemJson.name || '').toString();\n\n  const fileNameLower = (fileNameFromBinary || fileNameFromJson || 'unknown').toString().toLowerCase();\n\n  // DETECTAR MIME y fileName como en tu code original\n  const mime = firstBinaryKey ? ( (binCandidate && (binCandidate.mimeType || binCandidate.fileType)) || (itemJson.mimeType || '') ).toString().toLowerCase() : (itemJson.mimeType || '').toString().toLowerCase();\n  const fileName = fileNameLower;\n  const ext = fileName.includes('.') ? fileName.split('.').pop() : '';\n\n  const clientFolder = itemJson.clientFolder || 'unknown_client';\n  let route = 'binary';\n  if (ext === 'csv') route = 'csv';\n  else if (ext === 'json') route = 'json';\n  else if (ext === 'txt') route = 'text';\n  else if (ext === 'pdf') route = 'pdf';\n  else if (ext === 'rtf') route = 'rtf';\n  else if (ext === 'html' || ext === 'htm') route = 'html';\n  else if (ext === 'xml') route = 'xml';\n  else if (ext === 'xls') route = 'xls';\n  else if (ext === 'xlsx') route = 'xlsx';\n  else if (ext === 'ods') route = 'ods';\n  else if (['doc','docx','odt'].includes(ext)) route = 'needs_conversion';\n  else if (mime.includes('spreadsheet')) route = 'ods';\n  else if (mime.includes('excel')) route = 'xlsx';\n  else if (mime.includes('word') || mime.includes('officedocument') || mime.includes('opendocument')) route = 'needs_conversion';\n\n  // Intentar extraer base64 usando helper\n  const base64 = extractBase64FromBinaryObj(binCandidate, itemJson);\n\n  // reconstruir binary sólo si tenemos base64 real\n  let rebuiltBinary = {};\n  let debug = { rehydrated: false, reason: null, binaryKeys, sampleKeys: firstBinaryKey ? Object.keys(binCandidate || {}) : [] };\n\n  if (base64) {\n    rebuiltBinary.data = {\n      data: base64,\n      fileName: binCandidate?.fileName || itemJson.fileName || itemJson.name || 'file',\n      mimeType: binCandidate?.mimeType || itemJson.mimeType || 'application/octet-stream'\n    };\n    debug.rehydrated = true;\n    debug.reason = 'found_base64_from_candidate_or_json';\n  } else {\n    debug.rehydrated = false;\n    debug.reason = 'no_content_found_in_binary_or_json';\n  }\n\n  // Si no reconstruimos, devolvemos binary vacío {} (evita data: undefined). \n  // Si prefieres conservar metadata original, podrías devolver itemBinary tal cual, \n  // pero eso muestra metadata sin data (y la UI no podrá descargar).\n  const binaryToReturn = rebuiltBinary.data ? rebuiltBinary : {};\n\n  // Construir json de salida (manteniendo el json original + metadatos)\n  const outJson = {\n    ...itemJson,\n    route,\n    extension: ext || null,\n    fileName,\n    mimeType: mime,\n    clientFolder,\n    _debug: debug\n  };\n\n  out.push({\n    json: outJson,\n    binary: binaryToReturn\n  });\n}\n\n// Retornar todos los items procesados\nreturn out;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        1120,
        -48
      ],
      "name": "Code in JavaScript45",
      "id": "a8b4d507-c683-41c8-b409-5491df392671"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "loose",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{$json.route}}",
                    "rightValue": "csv",
                    "operator": {
                      "type": "string",
                      "operation": "equals"
                    },
                    "id": "de9b5351-7c32-4a1f-911a-3eec9ee13c77"
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "loose",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "85d22792-b250-46cc-beda-4b871d2de848",
                    "leftValue": "={{$json.route}}",
                    "rightValue": "json",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "loose",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "78239b90-3ae9-4b70-969c-2abf410bd85b",
                    "leftValue": "={{$json.route}}",
                    "rightValue": "text",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "loose",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "8cdf02b0-70b9-46c4-9679-cc49db2d36ff",
                    "leftValue": "={{$json.route}}",
                    "rightValue": "pdf",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "loose",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "c79acc76-0111-473c-ac8a-58d1d78bbf86",
                    "leftValue": "={{$json.route}}",
                    "rightValue": "rtf",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "loose",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "bbcb292d-5e83-4450-afa6-2ccab8843b96",
                    "leftValue": "={{$json.route}}",
                    "rightValue": "=html",
                    "operator": {
                      "type": "string",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "loose",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "a7026470-b1d8-4963-84ce-15d8a25ae135",
                    "leftValue": "={{$json.route}}",
                    "rightValue": "xml",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "loose",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "b7bd5399-26de-4e77-9535-0a35d57a76d1",
                    "leftValue": "={{$json.route}}",
                    "rightValue": "ods",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "loose",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "8d98a282-c283-4487-aa01-0e12cda27b28",
                    "leftValue": "={{$json.route}}",
                    "rightValue": "xls",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "loose",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "287c093b-90f6-43bd-abaa-5d14821d926f",
                    "leftValue": "={{$json.route}}",
                    "rightValue": "xlsx",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "loose",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "f98ec426-dbf0-48a1-9bc0-472f497b878c",
                    "leftValue": "={{$json.route}}",
                    "rightValue": "binary",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "loose",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "7ad4bab7-0a3c-4bcb-b376-7a05b6f86cb1",
                    "leftValue": "={{$json.route}}",
                    "rightValue": "needs_conversion",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "looseTypeValidation": true,
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        1408,
        -208
      ],
      "name": "Switch20",
      "alwaysOutputData": false,
      "id": "06713573-6e52-40a3-96bc-78cbc5ce03bb"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": true,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    },
                    "id": "e5fed3f3-5c41-4aec-baae-13865da37d20"
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "8d725a86-131f-461a-b707-dfb8a032d6bf",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": false,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        2672,
        -880
      ],
      "name": "Switch8",
      "id": "2aa91e50-b610-4157-ae55-0700946374c1"
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "a3680f59-d40b-488e-9c2d-5ab5b4077ff5",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "email_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "b92d001c-7398-4987-ae4f-9a6dc20e2bea",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "http_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "d7ba6aa7-ae3f-41f1-8d6b-455881c30669",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "sftp_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            }
          ],
          "combinator": "or"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        1712,
        912
      ],
      "name": "Is Email Source?11",
      "id": "1cd9571b-b92c-483b-a391-3aa18f2138f2"
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "a3680f59-d40b-488e-9c2d-5ab5b4077ff5",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "email_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "cb55711f-2318-4259-98ef-7d5305f66a14",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "http_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "b7f0a60d-6662-4010-acbe-8ae63ed86384",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "sftp_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            }
          ],
          "combinator": "or"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        1712,
        752
      ],
      "name": "Is Email Source?10",
      "id": "233004ed-026e-4a7f-b2b1-5399272761ed"
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "a3680f59-d40b-488e-9c2d-5ab5b4077ff5",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "email_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "e4762089-4c05-4c31-9e4b-3044237a1fa0",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "http_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "1015f095-e17d-47bb-aee9-8b4d74a7020f",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "sftp_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            }
          ],
          "combinator": "or"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        1712,
        592
      ],
      "name": "Is Email Source?9",
      "id": "e13db7c4-4aab-4ffd-937c-5e3b60196105"
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "a3680f59-d40b-488e-9c2d-5ab5b4077ff5",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "email_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "71193011-5120-405a-ad61-c94bf661a1fd",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "http_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "5870c86b-829b-4282-89a8-989133ece887",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "sftp_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            }
          ],
          "combinator": "or"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        1712,
        432
      ],
      "name": "Is Email Source?8",
      "id": "5ad10841-f582-4bba-a3d6-8bac6c1586ab"
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "a3680f59-d40b-488e-9c2d-5ab5b4077ff5",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "email_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "95dbf886-0a01-416c-a3af-558d67605a7d",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "http_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "db949265-2136-4c36-abd0-feeecb1b1afb",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "sftp_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            }
          ],
          "combinator": "or"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        1712,
        272
      ],
      "name": "Is Email Source?7",
      "id": "027b3164-0ce2-4ef0-98a9-b29f32fe1052"
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "a3680f59-d40b-488e-9c2d-5ab5b4077ff5",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "email_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "8d775793-338e-4099-90f5-dc5fb84d6d58",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "http_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "c31c07c0-acd2-4844-a0d2-063cfe7710fd",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "sftp_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            }
          ],
          "combinator": "or"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        1712,
        -64
      ],
      "name": "Is Email Source?6",
      "id": "990b230a-fde2-4513-9016-f0579b801eb2"
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "a3680f59-d40b-488e-9c2d-5ab5b4077ff5",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "email_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "bec59f17-6596-41e3-9e18-47d5e80bb992",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "http_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "cacefc8a-a171-4cb7-8792-06d15b4f88df",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "sftp_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            }
          ],
          "combinator": "or"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        1712,
        -240
      ],
      "name": "Is Email Source?5",
      "id": "ab8eb106-ec4f-498f-a448-68018bfa38cf",
      "disabled": true
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "a3680f59-d40b-488e-9c2d-5ab5b4077ff5",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "email_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "3965457c-0e19-452e-a1a4-92d02884faa3",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "http_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "4ec8e33c-0a9d-42a6-9f78-9ddcd6a28b0f",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "sftp_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            }
          ],
          "combinator": "or"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        1712,
        -400
      ],
      "name": "Is Email Source?4",
      "id": "2454b23e-2ac2-4456-82a3-4f82330a512f"
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "a3680f59-d40b-488e-9c2d-5ab5b4077ff5",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "email_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "fc877820-832d-4c37-aca3-2682e15ea852",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "http_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "e6d3ed71-b5d1-42be-83a8-6728e0fb81c8",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "sftp_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            }
          ],
          "combinator": "or"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        1712,
        -560
      ],
      "name": "Is Email Source?3",
      "id": "e6b4080b-252d-4dc5-b96e-8eb79677ab4a"
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "a3680f59-d40b-488e-9c2d-5ab5b4077ff5",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "email_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "ffb61d44-998b-458c-8f44-402f4d3b630d",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "http_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "d649058e-9631-4b6e-b18f-1e73dd9bc97b",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "sftp_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            }
          ],
          "combinator": "or"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        1712,
        -720
      ],
      "name": "Is Email Source?2",
      "id": "c5eaf0b3-4e6b-4e76-9bb2-060e83f7a510"
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "a3680f59-d40b-488e-9c2d-5ab5b4077ff5",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "email_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "2e2a4411-96cc-4fd0-bbdb-810f2b5973fe",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "http_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "bab665cf-edd0-4fe5-ac88-0ffdb53a21ad",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "sftp_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            }
          ],
          "combinator": "or"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        1712,
        112
      ],
      "name": "Is Email Source?1",
      "id": "9a3641a1-269a-4432-a313-337e511bb7e2"
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "a3680f59-d40b-488e-9c2d-5ab5b4077ff5",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "email_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "f26b5ee1-8b56-43fa-b89e-c57ac5c4c6c1",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "http_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            },
            {
              "id": "e7c6c080-335d-46a6-9bbb-d8ad117ddbc1",
              "leftValue": "={{ $json.folderId }}",
              "rightValue": "sftp_trigger",
              "operator": {
                "type": "string",
                "operation": "equals",
                "name": "filter.operator.equals"
              }
            }
          ],
          "combinator": "or"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.if",
      "typeVersion": 2.3,
      "position": [
        1712,
        -880
      ],
      "name": "Is Email Source?",
      "id": "4dc35774-e6f2-4481-af27-c2e59ce543b0"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\nlet downloads = [];\n\ntry {\n  downloads = $('Download file NEEDS_CONVERSION').all();\n} catch (e) {\n  downloads = $input.all();\n}\n\n/* =========================\n   decodificador bsc\n========================= */\nfunction decodeHtmlEntities(str) {\n  if (!str) return \"\";\n  return str.replace(/&(#x?)?([^;]+);/g, (m, h, code) => {\n    if (h) {\n      try {\n        return h === '#x'\n          ? String.fromCharCode(parseInt(code, 16))\n          : String.fromCharCode(parseInt(code, 10));\n      } catch { return m; }\n    }\n    const map = {\n      amp: \"&\", lt: \"<\", gt: \">\", quot: '\"', apos: \"'\",\n      nbsp: \" \", aacute: \"á\", eacute: \"é\", iacute: \"í\",\n      oacute: \"ó\", uacute: \"ú\", ntilde: \"ñ\",\n      Aacute:\"Á\", Eacute:\"É\", Iacute:\"Í\",\n      Oacute:\"Ó\", Uacute:\"Ú\", Ntilde:\"Ñ\"\n    };\n    return map[code] || m;\n  });\n}\n\n/* =========================\n   Helpers\n========================= */\nfunction detectDelimiterFromLines(lines) {\n  const candidates = [',',';','\\t','|'];\n  let best = null, bestCount = -1, bestIdx = -1;\n  for (let idx = 0; idx < lines.length; idx++) {\n    const line = lines[idx] || '';\n    for (const c of candidates) {\n      const count = (line.match(new RegExp(`\\\\${c}`, 'g')) || []).length;\n      if (count > bestCount) { bestCount = count; best = c; bestIdx = idx; }\n    }\n  }\n  return bestCount > 0 ? { sep: best, headerIndex: bestIdx } : { sep: null, headerIndex: -1 };\n}\n\n/* =========================\n   Main\n========================= */\nfor (const d of downloads) {\n  const meta = d.json || {};\n  let rawText = '';\n  if (typeof meta.text === 'string' && meta.text.trim() !== '') {\n    rawText = meta.text;\n  } else if (typeof meta.html === 'string' && meta.html.trim() !== '') {\n    rawText = meta.html;\n  } else if (d.binary && d.binary.data && d.binary.data.data) {\n    try {\n      rawText = Buffer.from(d.binary.data.data, 'base64').toString('utf8');\n    } catch (e) {\n      rawText = (meta.text || meta.html || '') + '';\n    }\n  } else {\n    rawText = (meta.text || meta.html || '') + '';\n  }\n\n  rawText = rawText.replace(/^\\uFEFF/, '').trim();\n  const source = {\n    fileId: meta.id ?? null,\n    fileName: meta.name ?? meta.fileName ?? null,\n    clientFolder: meta.clientFolder ?? \"Sin Cliente\",\n    extractor: \"conversion_fallback\",\n    route: meta.route ?? null\n  };\n\n  if (!rawText) {\n    out.push({ json: { isStructured: false, reason: \"empty\", source, data: {}, raw: null } });\n    continue;\n  }\n\n  let text = rawText;\n  if (text.toLowerCase().includes('<html')) {\n    text = text\n      .replace(/<\\/(p|div|br|h[1-6]|li|tr|td|th)>/gi, '\\n')\n      .replace(/<style[\\s\\S]*?<\\/style>/gi, \"\")\n      .replace(/<script[\\s\\S]*?<\\/script>/gi, \"\")\n      .replace(/<[^>]+>/g, \" \");\n    text = decodeHtmlEntities(text).trim();\n  }\n\n  const linesAll = text.split(/\\r?\\n/).map(l => l.replace(/\\s+/g,' ').trim());\n  const nonEmptyLines = linesAll.filter(l => l.length > 0);\n\n  if (!nonEmptyLines.length) {\n    out.push({ json: { isStructured: false, reason: \"free_text_after_cleaning\", source, data: { content: rawText.substring(0, 1000) }, raw: null } });\n    continue;\n  }\n\n  const { sep, headerIndex } = detectDelimiterFromLines(nonEmptyLines);\n  if (!sep) {\n    out.push({ json: { isStructured: false, reason: \"free_text\", source, data: { content: text }, raw: null } });\n    continue;\n  }\n\n  const rowsLines = nonEmptyLines.slice(Math.max(0, headerIndex));\n  const rows = rowsLines.map(l => l.split(sep).map(v => (v ?? '').trim()));\n\n  // KEY/VALUE inline\n  if (rows.length === 1 && rows[0].length >= 2 && rows[0].length % 2 === 0) {\n    const obj = {};\n    for (let i = 0; i < rows[0].length; i += 2) {\n      const k = rows[0][i] ?? `col${i}`;\n      const v = rows[0][i+1] ?? \"\";\n      if (k && v !== \"\") obj[k] = v;\n    }\n    if (Object.keys(obj).length === 0) {\n      out.push({ json: { isStructured: false, reason: \"empty_key_value_inline\", source, data: { content: text }, raw: null } });\n    } else {\n      out.push({ json: { isStructured: true, format: \"key_value_inline\", source, data: obj, rawData: null } }); // REGLA 1\n    }\n    continue;\n  }\n\n  // Tabla\n  if (rows.length > 1) {\n    const headers = rows[0].map(h => (h ?? '').toString().trim());\n    const expectedCols = headers.length;\n    const consistent = rows.slice(1).every(r => r.length === expectedCols);\n\n    if (!consistent) {\n      out.push({ json: { isStructured: false, reason: \"inconsistent_table\", source, data: { content: text }, raw: null } });\n      continue;\n    }\n\n    rows.slice(1).forEach(r => {\n      const obj = {};\n      for (let i = 0; i < expectedCols; i++) {\n        const key = headers[i] || `col${i+1}`;\n        obj[key] = r[i] ?? \"\";\n      }\n      out.push({ json: { isStructured: true, format: \"table_row\", source, data: obj, rawData: null } }); // REGLA 1\n    });\n    continue;\n  }\n\n  out.push({ json: { isStructured: false, reason: \"unknown_format\", source, data: { content: text }, raw: null } });\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2224,
        912
      ],
      "name": "Code in JavaScript33",
      "id": "cb1338c4-a7b2-4c6b-bf8d-610512036563"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\nlet downloads = [];\n\ntry {\n  downloads = $('Download file BINARIO').all();\n} catch (e) {\n  downloads = $input.all();\n}\n\nconst kvLineRegex = new RegExp('^[\\\\p{L}\\\\d _\\\\-.]+:\\\\s*','u');\n\nfor (const d of downloads) {\n  const meta = d.json || {};\n  let rawText = '';\n  if (d.binary && d.binary.data && d.binary.data.data) {\n    try {\n      rawText = Buffer.from(d.binary.data.data, 'base64').toString('utf8');\n    } catch (e) {\n      rawText = (meta.text || '') + '';\n    }\n  } else {\n    rawText = (meta.text || '') + '';\n  }\n\n  rawText = rawText.replace(/^\\uFEFF/, ''); \n  const text = rawText.toString().trim();\n\n  const source = {\n    fileId: meta.id ?? null,\n    fileName: meta.name ?? meta.fileName ?? null,\n    clientFolder: meta.clientFolder ?? \"Sin Cliente\",\n    extractor: \"text_or_pdf\",\n    route: meta.route ?? null\n  };\n\n  if (!text) {\n    out.push({ json: { isStructured: false, reason: \"empty_text\", source, data: {}, raw: null } });\n    continue;\n  }\n\n  const linesAll = text.split(/\\r?\\n/);\n  const lines = linesAll.map(l => l.trim()).filter(l => l !== '');\n\n  // 1) Detectar key:value multilínea\n  const threshold = Math.max(1, Math.ceil(lines.length * 0.6));\n  const kvMatches = lines.filter(l => kvLineRegex.test(l));\n  \n  if (kvMatches.length >= threshold) {\n    const obj = {};\n    for (const l of kvMatches) {\n      const idx = l.indexOf(':');\n      if (idx === -1) continue;\n      const k = l.slice(0, idx).trim();\n      let v = l.slice(idx + 1).trim();\n      if (v === 'null') v = null;\n      if (v === '' || v === null) continue;\n      obj[k] = v;\n    }\n\n    if (Object.keys(obj).length === 0) {\n      out.push({ json: { isStructured: false, reason: \"free_text_or_empty_kv\", source, data: { content: text }, raw: null } });\n      continue;\n    }\n\n    out.push({\n      json: {\n        isStructured: true,\n        format: \"key_value_multiline\",\n        source,\n        data: obj,\n        rawData: null // <-- REGLA 1: Limpieza\n      }\n    });\n    continue;\n  }\n\n  // 2) Detectar tablas de ancho fijo o texto libre\n  const hasMultipleSpaces = lines.some(l => /\\s{2,}/.test(l));\n  const headerLine = linesAll[0] || '';\n  const hasSeparators = headerLine.includes(',') || headerLine.includes(';') || headerLine.includes('\\t') || headerLine.includes('|');\n\n  if (hasMultipleSpaces && !hasSeparators) {\n    out.push({ json: { isStructured: false, reason: \"fixed_width_table_detected\", source, data: { content: text }, raw: null } });\n    continue;\n  }\n\n  out.push({ json: { isStructured: false, reason: \"free_text\", source, data: { content: text }, raw: null } });\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2320,
        752
      ],
      "name": "Code in JavaScript32",
      "id": "02295979-986a-4329-a5b3-fd10792196c3"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.splitInBatches",
      "typeVersion": 3,
      "position": [
        2128,
        592
      ],
      "name": "Loop Over Items6",
      "id": "870d65c3-cea3-4f0c-8efe-b74bfd557d13"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst rows = $input.all();\nconst out = [];\n\n// 1. Recuperamos la metadata del Loop una sola vez\nlet currentFile = {};\ntry {\n  currentFile = $('Loop Over Items6').first().json;\n} catch (e) {\n  currentFile = rows[0]?.json?.source || {};\n}\n\nconst source = {\n  fileId: currentFile.id || currentFile.fileId || null,\n  fileName: currentFile.name || currentFile.fileName || null,\n  clientFolder: currentFile.clientFolder || \"Sin Cliente\",\n  extractor: \"xlsx\",\n  route: currentFile.route || null\n};\n\nfor (const row of rows) {\n  const rowData = row.json;\n\n  // Extraemos solo los datos reales de la fila, omitiendo 'source' si ya viniera inyectado\n  const { source: tempSource, ...pureData } = rowData;\n\n  // 1. Validación de fila vacía (Evita filas fantasma de Excel)\n  const isEmpty = Object.values(pureData).every(val => val === '' || val === null || val === undefined);\n\n  if (!rowData || Object.keys(pureData).length === 0 || isEmpty) {\n    out.push({\n      json: {\n        isStructured: false,\n        reason: \"empty_or_invalid_row\",\n        source: source,\n        data: {},     // Enviamos objeto vacío\n        raw: null     // <--- REGLA 1 & 2: Eliminamos para liberar RAM\n      }\n    });\n    continue;\n  }\n\n  // 2. Salida estandarizada: source + data\n  out.push({\n    json: {\n      isStructured: true,\n      format: \"tabular_row\",\n      extractor: \"xlsx\",\n      source: source,\n      data: pureData, // Usamos los datos limpios\n      raw: null,      // <--- REGLA 1 & 2: Eliminamos duplicidad\n      rawData: null   // <--- REGLA 1 & 2: Aseguramos limpieza total\n    }\n  });\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2480,
        592
      ],
      "name": "Code in JavaScript13",
      "id": "5cf298ca-b990-4d30-a1b0-c86cc2d61e69"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.splitInBatches",
      "typeVersion": 3,
      "position": [
        2128,
        432
      ],
      "name": "Loop Over Items5",
      "id": "cb879867-3dae-449f-9f00-0c8bb2171f6f"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.splitInBatches",
      "typeVersion": 3,
      "position": [
        2128,
        272
      ],
      "name": "Loop Over Items4",
      "id": "5b4d640c-6e7b-4c2e-aa3d-b9c4871416f1"
    },
    {
      "parameters": {
        "operation": "ods",
        "options": {
          "readAsString": true
        }
      },
      "type": "n8n-nodes-base.extractFromFile",
      "typeVersion": 1.1,
      "position": [
        2320,
        272
      ],
      "name": "Extract from File9",
      "id": "ebb9e004-fb65-4ea6-9896-5fc2aee7c220"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\nlet downloads = [];\n\ntry {\n  downloads = $('Download file XML').all();\n} catch (e) {\n  downloads = $input.all();\n}\n\nfor (const d of downloads) {\n  const meta = d.json || {};\n\n  // Obtener texto original\n  let rawText = '';\n  if (typeof meta.text === 'string' && meta.text.trim() !== '') {\n    rawText = meta.text;\n  } else if (d.binary && d.binary.data && d.binary.data.data) {\n    try {\n      rawText = Buffer.from(d.binary.data.data, 'base64').toString('utf8');\n    } catch (e) {\n      rawText = '';\n    }\n  } else {\n    rawText = (meta.text || '') + '';\n  }\n\n  rawText = rawText.replace(/^\\uFEFF/, '');\n\n  const source = {\n    fileId: meta.id ?? null,\n    fileName: meta.name ?? meta.fileName ?? null,\n    clientFolder: meta.clientFolder ?? 'Sin Cliente',\n    extractor: 'xml_extractor',\n    route: meta.route ?? null\n  };\n\n  if (!rawText || !rawText.trim()) {\n    out.push({\n      json: { isStructured: false, reason: 'empty_xml', source, data: {}, raw: null }\n    });\n    continue;\n  }\n\n  // 1) Buscar etiquetas <registro>\n  const registros = [...rawText.matchAll(/<registro\\b[^>]*>([\\s\\S]*?)<\\/registro>/gi)];\n\n  if (!registros.length) {\n    out.push({\n      json: { \n        isStructured: false, \n        reason: 'xml_no_records', \n        source, \n        data: { content: rawText.substring(0, 1000) }, // Guardamos un fragmento por si acaso\n        raw: null \n      }\n    });\n    continue;\n  }\n\n  // 2) Extraer campos por cada registro\n  for (const r of registros) {\n    const inner = r[1] ?? '';\n    const fields = [...inner.matchAll(/<([^>\\s\\/]+)[^>]*>([\\s\\S]*?)<\\/\\1>/g)];\n    const obj = {};\n\n    for (const f of fields) {\n      const key = f[1];\n      const value = f[2]; \n      obj[key] = value;\n    }\n\n    out.push({\n      json: {\n        isStructured: true,\n        format: 'xml_record',\n        source,\n        data: obj,\n        rawData: null // <-- REGLA 1: Eliminamos la repetición del XML original\n      }\n    });\n  }\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2224,
        112
      ],
      "name": "Code in JavaScript31",
      "id": "d18af736-be05-42eb-9f34-5f31cf9d5bd5"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\nlet downloads = [];\n\ntry {\n  downloads = $('Download file HTML').all();\n} catch (e) {\n  downloads = $input.all();\n}\n\n// ---------- Utils (Tal cual los tenías) ----------\nfunction decodeHtmlEntities(str) {\n  if (!str) return str;\n  const map = { '&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'\"',\"&apos;\":\"'\",'&nbsp;':' ' };\n  str = str.replace(/&[a-zA-Z]+;/g, m => map[m] ?? m);\n  str = str.replace(/&#(\\d+);/g, (_, n) => String.fromCharCode(n));\n  str = str.replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));\n  return str;\n}\n\nfunction stripTags(s) {\n  return s.replace(/<[^>]+>/g, '').trim();\n}\n\nfunction parseSimpleCSVLines(linesArr, delim) {\n  const joined = linesArr.join('\\n');\n  const rows = [];\n  let cur = '', row = [], inQuotes = false;\n  let i = 0;\n  while (i < joined.length) {\n    const ch = joined[i];\n    if (ch === '\"') {\n      if (inQuotes && joined[i+1] === '\"') { cur += '\"'; i += 2; continue; }\n      inQuotes = !inQuotes; i++; continue;\n    }\n    if (!inQuotes && ch === delim) { row.push(cur); cur = ''; i++; continue; }\n    if (!inQuotes && ch === '\\n') { row.push(cur); rows.push(row); row = []; cur = ''; i++; continue; }\n    if (!inQuotes && ch === '\\r') { if (joined[i+1] === '\\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; i++; continue; }\n    cur += ch; i++;\n  }\n  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }\n  return rows;\n}\n\nfunction tryParseKeyValueWithNumericJoin(tokens) {\n  const obj = {};\n  let i = 0;\n  const n = tokens.length;\n  while (i < n) {\n    const rawKey = (tokens[i] ?? '').trim();\n    if (rawKey === '') return null;\n    const j = i + 1;\n    if (j >= n) return null;\n    let valueParts = [ (tokens[j] ?? '').trim() ];\n    let k = j;\n    while (k + 1 < n) {\n      const look = (tokens[k+1] ?? '').trim();\n      if (/^\\d{1,3}$/.test(look)) { valueParts.push(look); k++; continue; }\n      if (/^[\\d.,]+$/.test(look) && /^[\\d.,]+$/.test(valueParts[valueParts.length-1])) {\n        valueParts.push(look); k++; continue;\n      }\n      break;\n    }\n    const value = valueParts.join(',');\n    obj[rawKey] = value;\n    i = k + 1;\n  }\n  return obj;\n}\n\n// ---------- Main loop ----------\nfor (const d of downloads) {\n  const meta = d.json || {};\n  let rawText = '';\n  if (typeof meta.text === 'string' && meta.text.trim()) { rawText = meta.text; }\n  else if (typeof meta.html === 'string' && meta.html.trim()) { rawText = meta.html; }\n  else if (d.binary?.data?.data) {\n    try { rawText = Buffer.from(d.binary.data.data, 'base64').toString('utf8'); } catch { rawText = ''; }\n  }\n\n  rawText = (rawText || '').replace(/^\\uFEFF/, '');\n  const source = {\n    fileId: meta.id ?? null,\n    fileName: meta.name ?? meta.fileName ?? null,\n    clientFolder: meta.clientFolder ?? 'Sin Cliente',\n    extractor: 'html_mixed',\n    route: meta.route ?? 'html'\n  };\n\n  if (!rawText.trim()) {\n    out.push({ json: { isStructured: false, reason: 'empty_html_text', source, data: {}, raw: null } });\n    continue;\n  }\n\n  const lower = rawText.toLowerCase();\n\n  // 1. LÓGICA TABLAS (Prioridad 1)\n  if (lower.includes('<table')) {\n    try {\n      const trs = [...rawText.matchAll(/<tr[\\s\\S]*?<\\/tr>/gi)].map(m => m[0]);\n      const rows = trs.map(tr => {\n        return [...tr.matchAll(/<(td|th)[^>]*>([\\s\\S]*?)<\\/\\1>/gi)].map(c => decodeHtmlEntities(stripTags(c[2])));\n      }).filter(r => r.length);\n\n      if (rows.length >= 2) {\n        const headers = rows[0];\n        rows.slice(1).forEach(r => {\n          const obj = {};\n          headers.forEach((h,i) => { obj[h || `col${i+1}`] = String(r[i] ?? '').trim(); });\n          out.push({ json: { isStructured: true, format: 'html_table_row', source, data: obj, rawData: null } });\n        });\n        continue;\n      }\n    } catch {}\n  }\n\n  // 2. LIMPIEZA PARA TEXTO PLANO\n  let cleaned = rawText\n    .replace(/<style[\\s\\S]*?<\\/style>/gi, '')\n    .replace(/<script[\\s\\S]*?<\\/script>/gi, '')\n    .replace(/<\\/(p|div|br)>/gi, '\\n')\n    .replace(/<[^>]+>/g, ' ');\n\n  cleaned = decodeHtmlEntities(cleaned).replace(/\\r\\n/g, '\\n').replace(/\\n{2,}/g, '\\n').trim();\n  const lines = cleaned.split('\\n').map(l => l.trim()).filter(Boolean);\n\n  if (!lines.length) {\n    out.push({ json: { isStructured: false, reason: 'no_text_after_cleaning', source, data: { content: rawText }, raw: null } });\n    continue;\n  }\n\n  // 3. DETECTAR SEPARADOR Y PROBAR KEY-VALUE (Prioridad 2)\n  const headerLine = lines[0];\n  const seps = [',',';','\\t','|'];\n  let bestSep = null, max = -1;\n  for (const s of seps) {\n    const c = (headerLine.match(new RegExp(`\\\\${s}`, 'g')) || []).length;\n    if (c > max) { max = c; bestSep = s; }\n  }\n\n  // Si no hay separador claro, o si hay uno, intentamos KV Inline\n  const trySep = bestSep || seps.find(s => headerLine.includes(s));\n  if (trySep) {\n    const tokens = headerLine.split(trySep).map(t => t.trim());\n    const kv = tryParseKeyValueWithNumericJoin(tokens);\n    if (kv) {\n      out.push({ json: { isStructured: true, format: 'key_value_inline', source, data: kv, rawData: null } });\n      continue;\n    }\n  }\n\n  // 4. SI NO ES KV, PROBAR TABLA CSV-LIKE\n  if (bestSep && max > 0) {\n    const csvRows = parseSimpleCSVLines(lines, bestSep);\n    if (csvRows && csvRows.length >= 2) {\n      const headers = csvRows[0];\n      csvRows.slice(1).forEach(r => {\n        const obj = {};\n        headers.forEach((h,i) => obj[h || `col${i+1}`] = String(r[i] ?? '').trim());\n        out.push({ json: { isStructured: true, format: 'table_row', source, data: obj, rawData: null } });\n      });\n      continue;\n    }\n  }\n\n  // 5. SI TODO FALLA -> FREE TEXT\n  out.push({ json: { isStructured: false, reason: 'unable_to_parse_table', source, data: { content: cleaned }, raw: null } });\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2224,
        -64
      ],
      "name": "Code in JavaScript30",
      "id": "a29d4f0b-ccc7-40e5-90f1-a9c7c981961c"
    },
    {
      "parameters": {
        "operation": "pdf",
        "options": {}
      },
      "type": "n8n-nodes-base.extractFromFile",
      "typeVersion": 1.1,
      "position": [
        2224,
        -400
      ],
      "name": "Extract from File3",
      "id": "5798a9f5-1a95-4e0f-98f2-eef36d7b3fcd"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\nlet downloads = [];\n\ntry {\n  downloads = $('Download file TEXT FILE').all();\n} catch (e) {\n  downloads = $input.all(); \n}\n\n// regex para detectar líneas key:value (soporta letras Unicode)\nconst kvLineRegex = new RegExp('^[\\\\p{L}\\\\d _\\\\-.]+:\\\\s*','u');\n\nfor (const d of downloads) {\n  const meta = d.json || {};\n\n  // obtener texto original (soporta binary.data.data o meta.text)\n  let rawText = null;\n  if (d.binary && d.binary.data && d.binary.data.data) {\n    try {\n      rawText = Buffer.from(d.binary.data.data, 'base64').toString('utf8');\n    } catch (e) {\n      rawText = (meta.text || '') + '';\n    }\n  } else {\n    rawText = (meta.text || '') + '';\n  }\n\n  rawText = rawText.replace(/^\\uFEFF/, ''); // quitar BOM si existe\n  const text = rawText.toString().trim();\n\n  const source = {\n    fileId: meta.id ?? null,\n    fileName: meta.name ?? meta.fileName ?? null,\n    clientFolder: meta.clientFolder ?? \"Sin Cliente\",\n    extractor: \"text_or_pdf\",\n    route: meta.route ?? null\n  };\n\n  if (!text) {\n    out.push({\n      json: {\n        isStructured: false,\n        reason: \"empty_text\",\n        source,\n        data: {}, \n        raw: null // Siempre null\n      }\n    });\n    continue;\n  }\n\n  // dividir en líneas\n  const linesAll = text.split(/\\r?\\n/);\n  const lines = linesAll.map(l => l.trim()).filter(l => l !== '');\n\n  // 1) Detectar key:value multilinea\n  const kvMatches = lines.filter(l => kvLineRegex.test(l));\n  if (kvMatches.length >= Math.floor(lines.length * 0.6) && kvMatches.length > 0) {\n    const obj = {};\n    for (const l of kvMatches) {\n      const idx = l.indexOf(':');\n      if (idx === -1) continue;\n      const k = l.slice(0, idx).trim();\n      let v = l.slice(idx + 1).trim();\n      if (v === 'null') v = null;\n      obj[k] = v;\n    }\n\n    out.push({\n      json: {\n        isStructured: true, // ESTE SI ES ESTRUCTURADO\n        format: \"key_value_multiline\",\n        source,\n        data: obj,\n        raw: null\n      }\n    });\n    continue;\n  }\n\n  // 2) Detectar tablas de ancho fijo (No estructurado automáticamente)\n  const hasMultipleSpaces = lines.some(l => /\\s{2,}/.test(l));\n  const headerLine = linesAll[0] || '';\n  const hasSeparators = headerLine.includes(',') || headerLine.includes(';') || headerLine.includes('\\t') || headerLine.includes('|');\n\n  if (hasMultipleSpaces && !hasSeparators) {\n    out.push({\n      json: {\n        isStructured: false, // <--- CORRECTO: FALSE\n        reason: \"fixed_width_table_detected\",\n        source,\n        // TRUCO DE MEMORIA: Ponemos el texto en 'data' para no usar 'raw'\n        data: { text_content: text }, \n        raw: null \n      }\n    });\n    continue;\n  }\n\n  // 3) Texto libre (No estructurado)\n  out.push({\n    json: {\n      isStructured: false, // <--- CORRECTO: FALSE\n      reason: \"free_text\",\n      source,\n      // TRUCO DE MEMORIA: Ponemos el texto en 'data' para no usar 'raw'\n      data: { content: text },\n      raw: null\n    }\n  });\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2224,
        -560
      ],
      "name": "Code in JavaScript29",
      "id": "8d951612-b2f1-4169-abcf-37107de62898"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\nlet downloads = [];\n\ntry {\n  downloads = $('Download file CSV').all();\n} catch (e) {\n  downloads = $input.all(); \n}\n\nfunction detectDelimiter(headerLine) {\n  const candidates = [',',';','\\t','|'];\n  let best = ',';\n  let max = -1;\n  for (const c of candidates) {\n    const count = (headerLine.match(new RegExp(`\\\\${c}`, 'g')) || []).length;\n    if (count > max) { max = count; best = c; }\n  }\n  return best;\n}\n\nfunction parseCSVText(text, delimiter) {\n  const rows = [];\n  let cur = ''; let row = []; let inQuotes = false; let i = 0;\n  while (i < text.length) {\n    const ch = text[i];\n    if (ch === '\"' ) {\n      if (inQuotes && text[i+1] === '\"') { cur += '\"'; i += 2; continue; }\n      inQuotes = !inQuotes; i++; continue;\n    }\n    if (!inQuotes && ch === delimiter) { row.push(cur); cur = ''; i++; continue; }\n    if (!inQuotes && (ch === '\\n' || ch === '\\r')) {\n      if (ch === '\\r' && text[i+1] === '\\n') i++;\n      row.push(cur); rows.push(row); row = []; cur = ''; i++; continue;\n    }\n    cur += ch; i++;\n  }\n  if (cur !== '' || row.length > 0) { row.push(cur); rows.push(row); }\n  return rows;\n}\n\nfor (const d of downloads) {\n  const meta = d.json || {};\n  \n  // --- CAMBIO CLAVE AQUÍ: Detección flexible del binario ---\n  let binaryBuffer = null;\n  const binaryProperty = d.binary ? Object.keys(d.binary)[0] : null;\n\n  if (binaryProperty && d.binary[binaryProperty]) {\n    // Si viene de Drive es d.binary.data.data, si viene de Gmail es d.binary.data\n    const dataObj = d.binary[binaryProperty];\n    const base64Data = (typeof dataObj.data === 'string') ? dataObj.data : (dataObj.data?.data || null);\n    \n    if (base64Data) {\n      binaryBuffer = Buffer.from(base64Data, 'base64');\n    }\n  }\n\n  if (!binaryBuffer) {\n    out.push({\n      json: {\n        isStructured: false,\n        reason: \"no_binary_data\",\n        source: {\n          fileId: meta.id ?? null,\n          fileName: meta.name ?? meta.fileName ?? null,\n          clientFolder: meta.clientFolder ?? \"Sin Cliente\",\n          extractor: \"csv\"\n        }\n      }\n    });\n    continue;\n  }\n\n  // 1) obtener texto original\n  const rawText = binaryBuffer.toString('utf8');\n  const text = rawText.replace(/^\\uFEFF/, '');\n  const firstLineMatch = text.split(/\\r\\n|\\n/)[0] || '';\n  const delimiter = detectDelimiter(firstLineMatch);\n  const rows = parseCSVText(text, delimiter);\n\n  if (!rows || rows.length === 0) {\n    out.push({\n      json: {\n        isStructured: false,\n        reason: \"empty_or_unparsable_csv\",\n        source: {\n          fileId: meta.id ?? null,\n          fileName: meta.name ?? meta.fileName ?? null,\n          clientFolder: meta.clientFolder ?? \"Sin Cliente\",\n          extractor: \"csv\"\n        }\n      }\n    });\n    continue;\n  }\n\n  const headers = rows[0].map(h => h);\n\n  for (let r = 1; r < rows.length; r++) {\n    const row = rows[r];\n    const allEmpty = row.every(v => v === '' || v === null || v === undefined);\n    if (allEmpty) continue;\n\n    const obj = {};\n    for (let c = 0; c < headers.length; c++) {\n      const key = headers[c] ?? `column_${c+1}`;\n      const val = (c < row.length) ? row[c] : '';\n      obj[key] = val;\n    }\n\n    out.push({\n      json: {\n        isStructured: true,\n        format: \"tabular_row\",\n        extractor: \"csv\",\n        source: {\n          fileId: meta.id ?? null,\n          fileName: meta.name ?? meta.fileName ?? null,\n          clientFolder: meta.clientFolder ?? \"Sin Cliente\",\n          route: meta.route ?? null\n        },\n        data: obj,\n        rawData: null\n      }\n    });\n  }\n}\n\nreturn out;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2224,
        -880
      ],
      "name": "Code in JavaScript19",
      "id": "64c39953-145d-43da-b27c-5c98f03b8bf0"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\nlet downloads = [];\n\ntry {\n  downloads = $('Download file JSON').all();\n} catch (e) {\n  downloads = $input.all(); \n}\n\n// Convierte números a string ANTES del parse\nfunction protectNumbers(jsonText) {\n  return jsonText.replace(\n    /(:\\s*)(-?\\d+(?:\\.\\d+)?)/g,\n    '$1\"$2\"'\n  );\n}\n\nfor (const d of downloads) {\n  const meta = d.json || {};\n\n  if (!d.binary?.data?.data) {\n    out.push({\n      json: {\n        isStructured: false,\n        reason: \"no_binary_data\",\n        source: {\n          fileId: meta.id ?? null,\n          fileName: meta.name ?? meta.fileName ?? null,\n          clientFolder: meta.clientFolder ?? \"Sin Cliente\",\n          extractor: \"json\"\n        }\n      }\n    });\n    continue;\n  }\n\n  const rawText = Buffer\n    .from(d.binary.data.data, 'base64')\n    .toString('utf8');\n\n  let parsed;\n  try {\n    const safeText = protectNumbers(rawText);\n    parsed = JSON.parse(safeText);\n  } catch (e) {\n    out.push({\n      json: {\n        isStructured: false,\n        reason: \"invalid_json\",\n        source: {\n          fileId: meta.id ?? null,\n          fileName: meta.name ?? meta.fileName ?? null,\n          clientFolder: meta.clientFolder ?? \"Sin Cliente\",\n          extractor: \"json\"\n        },\n        rawData: null\n      }\n    });\n    continue;\n  }\n\n  const source = {\n    fileId: meta.id ?? null,\n    fileName: meta.name ?? meta.fileName ?? null,\n    clientFolder: meta.clientFolder ?? \"Sin Cliente\",\n    extractor: \"json\",\n    route: meta.route ?? null\n  };\n\n  out.push({\n    json: {\n      isStructured: true,\n      format: Array.isArray(parsed) ? \"json_array\" : \"json_object\",\n      source,\n      data: parsed,\n      rawData: null\n    }\n  });\n}\n\nreturn out;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2224,
        -720
      ],
      "name": "Code in JavaScript18",
      "id": "5a7ec7fa-cff7-4bf9-83ea-5faee5ab1da7"
    },
    {
      "parameters": {},
      "type": "n8n-nodes-base.merge",
      "typeVersion": 3.2,
      "position": [
        3344,
        32
      ],
      "name": "Merge4",
      "id": "7d20fe5d-cf6c-4beb-ae2e-881be146610e"
    },
    {
      "parameters": {
        "numberInputs": 6
      },
      "type": "n8n-nodes-base.merge",
      "typeVersion": 3.2,
      "position": [
        3200,
        496
      ],
      "name": "Merge3",
      "id": "18e52c2d-f3a5-4ce5-a8a0-9dc9b0f7cf5e"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": true,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    },
                    "id": "be636fb2-a5f4-40d9-a441-cf0390bbf368"
                  }
                ],
                "combinator": "and"
              },
              "renameOutput": true,
              "outputKey": "=structured"
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "50a4c535-7001-403b-8216-fbafd7a46c70",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": false,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        2672,
        752
      ],
      "name": "Switch12",
      "id": "e0904200-b72d-4e4e-9b9e-d7e7b58bec65"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": true,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    },
                    "id": "be636fb2-a5f4-40d9-a441-cf0390bbf368"
                  }
                ],
                "combinator": "and"
              },
              "renameOutput": true,
              "outputKey": "=structured"
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "50a4c535-7001-403b-8216-fbafd7a46c70",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": false,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        2672,
        592
      ],
      "name": "Switch11",
      "id": "73a2c9bd-e0ec-4750-abd1-5c493bcde12e"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": true,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    },
                    "id": "be636fb2-a5f4-40d9-a441-cf0390bbf368"
                  }
                ],
                "combinator": "and"
              },
              "renameOutput": true,
              "outputKey": "=structured"
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "50a4c535-7001-403b-8216-fbafd7a46c70",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": false,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        2672,
        432
      ],
      "name": "Switch9",
      "id": "a2fde81f-b762-4f3c-b054-dd727bf8994f"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": true,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    },
                    "id": "be636fb2-a5f4-40d9-a441-cf0390bbf368"
                  }
                ],
                "combinator": "and"
              },
              "renameOutput": true,
              "outputKey": "=structured"
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "50a4c535-7001-403b-8216-fbafd7a46c70",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": false,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        2672,
        272
      ],
      "name": "Switch10",
      "id": "c840afc6-3b55-42df-b23e-5616314aef18"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst rows = $input.all();\nconst out = [];\n\n// 1. Recuperamos la metadata una sola vez fuera del bucle\n// Usamos .first() para referenciar el archivo actual en el Loop\nlet currentFile = {};\ntry {\n  currentFile = $('Loop Over Items5').first().json;\n} catch (e) {\n  // Fallback defensivo\n  currentFile = rows[0]?.json?.source || {};\n}\n\nconst source = {\n  fileId: currentFile.id || currentFile.fileId || null,\n  fileName: currentFile.name || currentFile.fileName || null,\n  clientFolder: currentFile.clientFolder || \"Sin Cliente\",\n  extractor: \"xls\", \n  route: currentFile.route || null\n};\n\nfor (const row of rows) {\n  const rowData = row.json;\n\n  // Limpiamos posibles metadatos que n8n inyecta a veces en las filas\n  const { source: tempSource, ...pureData } = rowData;\n\n  // 2. Validación de fila vacía\n  // (Excel es famoso por generar filas con celdas vacías pero con estilo)\n  const isEmpty = Object.values(pureData).every(val => \n    val === '' || val === null || val === undefined\n  );\n\n  if (!rowData || Object.keys(pureData).length === 0 || isEmpty) {\n    out.push({\n      json: {\n        isStructured: false,\n        reason: \"empty_or_invalid_row\",\n        source: source,\n        data: {},     \n        raw: null     // <--- REGLA 1: Eliminamos 'raw'\n      }\n    });\n    continue;\n  }\n\n  // 3. Salida estandarizada\n  out.push({\n    json: {\n      isStructured: true,\n      format: \"tabular_row\",\n      extractor: \"xls\",\n      source: source,\n      data: pureData,\n      raw: null,      // <--- REGLA 2: Eliminamos duplicidad\n      rawData: null   // <--- REGLA 2: Aseguramos que este campo tampoco exista\n    }\n  });\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2480,
        432
      ],
      "name": "Code in JavaScript12",
      "id": "f3b3bb31-3766-4539-833d-74393a797eb4"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst rows = $input.all();\nconst out = [];\n\n// 1. Recuperamos la metadata una sola vez fuera del bucle para ahorrar recursos\n// Usamos .first() para obtener la referencia del archivo que está procesando el Loop\nlet currentFile = {};\ntry {\n  currentFile = $('Loop Over Items4').first().json;\n} catch (e) {\n  // Fallback por si el nombre del nodo cambia o no se encuentra\n  currentFile = rows[0]?.json?.source || {};\n}\n\nconst source = {\n  fileId: currentFile.id || null,\n  fileName: currentFile.name || currentFile.fileName || null,\n  clientFolder: currentFile.clientFolder || \"Sin Cliente\",\n  extractor: \"ods\",\n  route: currentFile.route || null\n};\n\nfor (const row of rows) {\n  const rowData = row.json;\n\n  // Si por alguna razón la fila ya trae metadatos administrativos, los ignoramos para la validación\n  const { source: tempSource, ...pureData } = rowData;\n\n  // 2. Validación de fila vacía (importante en ODS)\n  const isEmpty = Object.values(pureData).every(val => \n    val === '' || val === null || val === undefined\n  );\n\n  if (!rowData || Object.keys(pureData).length === 0 || isEmpty) {\n    out.push({\n      json: {\n        isStructured: false,\n        reason: \"empty_or_invalid\",\n        source: source,\n        data: {},     // Enviamos objeto vacío en lugar de la fila nula\n        raw: null     // <--- REGLA 1 & 2: Eliminamos rawData/raw para liberar RAM\n      }\n    });\n    continue;\n  }\n\n  // 3. Salida estandarizada\n  out.push({\n    json: {\n      isStructured: true,\n      format: \"tabular_row\",\n      extractor: \"ods\",\n      source: source,\n      data: pureData, // Enviamos solo los datos de la fila\n      raw: null       // <--- REGLA 1 & 2: Forzamos null para evitar duplicidad\n    }\n  });\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2480,
        272
      ],
      "name": "Code in JavaScript11",
      "id": "5c7af71e-b91f-4a75-897b-83e814cf0630"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": true,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    },
                    "id": "6e7f5a15-d2cf-46ec-aa38-f38f82afe897"
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "94d52b32-b0a3-4d46-9b04-040f233abeb4",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": false,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        2672,
        -720
      ],
      "name": "Switch7",
      "id": "84744234-dd0f-40cd-abf4-f2ee34f3d464"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": true,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    },
                    "id": "90baf949-a0fb-4d24-9a21-2c04ed913e14"
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "dbb1a198-3497-466a-ad4d-8542dbb2add3",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": false,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        2672,
        -560
      ],
      "name": "Switch6",
      "id": "f9632d2a-199d-4a9c-8b27-2211db98ba2d"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": true,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    },
                    "id": "e6489ed6-919d-407a-8c58-36198a3eabfa"
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "17fc9a95-b50a-4c16-8498-4f28c2259135",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": false,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        2672,
        -400
      ],
      "name": "Switch5",
      "id": "8c5df87e-8948-4c8d-946e-9b017784beba"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\n\nfor (const item of $input.all()) {\n    // Obtenemos el texto generado por el nodo 'Extract From PDF'\n    const text = (item.json.text || \"\").toString().trim();\n\n    // 1. Recuperamos la metadata del archivo original (Download file PDF)\n    let meta = {};\n    try {\n        // Buscamos el origen para heredar clientFolder, fileName, etc.\n        meta = $('Download file PDF').itemMatching(item).json;\n    } catch (e) {\n        meta = $('Download file PDF').first().json;\n    }\n\n    // Preparamos el objeto source estándar\n    const source = {\n        fileId: meta.id || null,\n        fileName: meta.name || null,\n        clientFolder: meta.clientFolder || \"Sin Cliente\",\n        extractor: \"pdf_extractor\",\n        route: meta.route || null\n    };\n\n    // 2. Validación: PDF sin texto (puede ser imagen/escaneado)\n    if (!text) {\n        out.push({ \n            json: { \n                isStructured: false, \n                reason: \"empty_text_or_scanned_pdf\",\n                source: source,\n                data: {}, // Data vacío para consistencia\n                raw: null // <--- MEMORIA: Null siempre\n            } \n        });\n        continue;\n    }\n\n    const lines = text.split(/\\r?\\n/).map(l => l.trim()).filter(Boolean);\n\n    /* =========================\n       1️⃣ DETECTAR KEY-VALUE (Estructurado)\n    ========================= */\n    // Regex simple para detectar pares clave: valor\n    const kvLines = lines.filter(l => /^[A-Za-z0-9_ -]+:\\s*/.test(l));\n    \n    // Si más del 60% de las líneas parecen ser clave-valor\n    if (kvLines.length >= Math.floor(lines.length * 0.6) && kvLines.length > 0) {\n        const obj = {};\n        for (const l of kvLines) {\n            const idx = l.indexOf(\":\");\n            const k = l.slice(0, idx).trim();\n            const v = l.slice(idx + 1).trim();\n            obj[k] = v === \"null\" ? null : v;\n        }\n\n        out.push({\n            json: {\n                isStructured: true,\n                format: \"key_value_multiline\",\n                source: source,\n                data: obj,\n                raw: null // <--- MEMORIA: Ya extrajimos la data, borramos raw\n            }\n        });\n        continue;\n    }\n\n    /* =========================\n       2️⃣ DETECTAR TABLAS (No Estructurado aún)\n    ========================= */\n    const hasMultipleSpaces = lines.some(l => /\\s{2,}/.test(l));\n    const hasNoSeparators = !lines[0].includes(\",\")\n        && !lines[0].includes(\";\")\n        && !lines[0].includes(\"\\t\")\n        && !lines[0].includes(\"|\");\n\n    if (hasMultipleSpaces && hasNoSeparators) {\n        out.push({\n            json: {\n                isStructured: false, // Sigue siendo false para tu lógica\n                reason: \"fixed_width_table_detected\",\n                source: source,\n                // <--- CAMBIO CLAVE:\n                // Movemos el texto a 'data' para que el Unificador lo procese \n                // como una columna llamada 'text_content'\n                data: { text_content: text }, \n                raw: null // Eliminamos raw\n            }\n        });\n        continue;\n    }\n\n    /* =========================\n       3️⃣ TEXTO LIBRE (No Estructurado)\n    ========================= */\n    out.push({\n        json: {\n            isStructured: false, // Sigue siendo false\n            reason: \"free_text\",\n            source: source,\n            // <--- CAMBIO CLAVE:\n            // Movemos el texto a 'data' como una columna 'content'\n            data: { content: text },\n            raw: null // Eliminamos raw\n        }\n    });\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2480,
        -400
      ],
      "name": "Code in JavaScript10",
      "id": "7d7c7251-ffe4-467f-9a9e-10af1ca6a07f"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\n\nfor (const item of $input.all()) {\n  const json = item.json;\n  \n  // Respetamos la bandera que viene del Code 1\n  const isStructured = !!json.isStructured;\n\n  // OBTENCIÓN DEL PAYLOAD (OPTIMIZADA PARA MEMORIA)\n  // Code 1 ahora pone TODO en .data (incluso si es texto libre, lo pone como {content: \"...\"})\n  // Solo usamos .raw como fallback de emergencia\n  let payload = json.data; \n\n  // Si Code 1 no envió data, intentamos recuperar raw (pero esto no debería pasar con el código nuevo)\n  if (!payload && json.raw) {\n      payload = { content: json.raw };\n  }\n\n  // Metadatos\n  let meta = json.source ?? null;\n  if (!meta) {\n    try {\n      meta = $('Download file TEXT FILE').itemMatching(item).json;\n    } catch (e) {\n      meta = $('Download file TEXT FILE').first().json;\n    }\n  }\n\n  const source = {\n    fileId: meta?.fileId ?? meta?.id ?? null,\n    fileName: meta?.fileName ?? meta?.name ?? null,\n    clientFolder: meta?.clientFolder ?? \"Sin Cliente\",\n    extractor: \"text_or_pdf\",\n    route: meta?.route ?? null\n  };\n\n  if (!payload) {\n    out.push({\n      json: {\n        isStructured: false,\n        reason: \"invalid_or_missing_payload\",\n        source,\n        data: {},\n        raw: null\n      }\n    });\n    continue;\n  }\n\n  // CONSTRUCCIÓN DE SALIDA\n  if (isStructured) {\n    // CASO ESTRUCTURADO (Key-Value)\n    out.push({\n      json: {\n        isStructured: true,\n        format: json.format ?? \"key_value_multiline\",\n        extractor: \"text_or_pdf\",\n        source,\n        data: payload,\n        raw: null // Siempre null\n      }\n    });\n  } else {\n    // CASO NO ESTRUCTURADO (Free Text / Tabla Fija)\n    out.push({\n      json: {\n        isStructured: false, // <--- SE MANTIENE FALSE\n        reason: json.reason ?? \"free_text\",\n        extractor: \"text_or_pdf\",\n        source,\n        // AQUÍ ESTÁ EL CAMBIO IMPORTANTE:\n        // Pasamos el payload en 'data' para que el Unificador lo lea como una columna\n        // pero mantenemos 'isStructured: false' para tu lógica de negocio.\n        data: payload, \n        raw: null // Siempre null para no duplicar memoria\n      }\n    });\n  }\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2480,
        -560
      ],
      "name": "Code in JavaScript9",
      "id": "77172603-cd57-4161-8257-22afbda563e2"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\n\nfor (const item of $input.all()) {\n  let payload = item.json?.data ?? item.json?.json ?? item.json ?? null;\n\n  // Si el payload es el wrapper entero, tomar .data\n  if (payload && typeof payload === 'object' && ('isStructured' in payload || 'format' in payload) && payload.data) {\n    payload = payload.data;\n  }\n\n  let meta = item.json?.source ?? null;\n  if (!meta) {\n    try {\n      meta = $('Download file JSON').itemMatching(item).json;\n    } catch (e) {\n      meta = $('Download file JSON').first().json;\n    }\n  }\n\n  const source = {\n    fileId: meta.fileId ?? meta.id ?? null,\n    fileName: meta.fileName ?? meta.name ?? null,\n    clientFolder: meta.clientFolder ?? \"Sin Cliente\",\n    extractor: \"json\",\n    route: meta.route ?? null\n  };\n\n  if (!payload || (typeof payload !== 'object' && !Array.isArray(payload))) {\n    continue; // Saltamos registros inválidos para no ensuciar el flujo\n  }\n\n  // Si es un array de objetos, emitimos cada uno por separado\n  if (Array.isArray(payload)) {\n    for (const row of payload) {\n      out.push({\n        json: {\n          isStructured: true,\n          format: \"json_array_item\",\n          source,\n          data: row,\n          rawData: null // <--- CAMBIO: Garantizamos que no viaje texto pesado\n        }\n      });\n    }\n  } else {\n    // Si es un objeto único\n    out.push({\n      json: {\n        isStructured: true,\n        format: \"json_object\",\n        source,\n        data: payload,\n        rawData: null\n      }\n    });\n  }\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2480,
        -720
      ],
      "name": "Code in JavaScript8",
      "id": "18e84ac8-dbda-4a40-8e2e-5ef897b95fea"
    },
    {
      "parameters": {
        "jsCode": "const out = [];\n\nfor (const item of $input.all()) {\n  let payload = item.json?.data ?? item.json ?? null;\n\n  if (payload && typeof payload === 'object' && ('isStructured' in payload || 'format' in payload) && payload.data) {\n    payload = payload.data;\n  }\n\n  let meta = item.json?.source ?? null;\n  if (!meta) {\n    try { meta = $('Download file CSV').itemMatching(item).json; } \n    catch (e) { meta = $('Download file CSV').first().json; }\n  }\n\n  const source = {\n    fileId: meta?.fileId ?? meta?.id ?? null,\n    fileName: meta?.fileName ?? meta?.name ?? null,\n    clientFolder: meta?.clientFolder ?? \"Sin Cliente\",\n    extractor: \"csv\",\n    route: meta?.route ?? null\n  };\n\n  if (!payload || Object.keys(payload).length === 0) continue;\n\n  out.push({\n    json: {\n      isStructured: true,\n      format: item.json?.format ?? \"tabular_row\",\n      extractor: \"csv\",\n      source,\n      data: payload,\n      rawData: null\n    }\n  });\n}\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2480,
        -880
      ],
      "name": "Code in JavaScript7",
      "id": "b8da2229-0f2f-401f-8c7d-7efe0cfc180f"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": true,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    },
                    "id": "50882f26-7171-4d64-a77a-948aa4e13bdd"
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "387553e5-2639-4887-9985-c84b3f275251",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": false,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        2672,
        912
      ],
      "name": "Switch4",
      "id": "0be3e761-159a-4e1b-9127-6eead2607eb9"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\n\nfunction resolveMeta(item) {\n  if (item.json?.source) return item.json.source;\n  try {\n    const m = $('Download file NEEDS_CONVERSION').itemMatching(item).json;\n    if (m) return m;\n  } catch (e) {}\n  try { return $('Download file NEEDS_CONVERSION').first().json; } catch (e) { return {}; }\n}\n\nfor (const item of $input.all()) {\n  const json = item.json;\n  const isStructured = json?.isStructured === true;\n  \n  // Extraer payload del campo 'data' (donde el Code 1 dejó la info)\n  let payload = json?.data || null;\n\n  const meta = resolveMeta(item) || {};\n  const source = {\n    fileId: meta.fileId ?? meta.id ?? null,\n    fileName: meta.fileName ?? meta.name ?? null,\n    clientFolder: meta.clientFolder ?? meta.client ?? \"Sin Cliente\",\n    extractor: \"conversion_fallback\",\n    route: meta.route ?? null\n  };\n\n  if (!payload || (isStructured && Object.keys(payload).length === 0)) {\n    out.push({\n      json: {\n        isStructured: false,\n        reason: json?.reason ?? \"invalid_or_empty_payload\",\n        source,\n        data: {},\n        raw: null,\n        rawData: null\n      }\n    });\n    continue;\n  }\n\n  out.push({\n    json: {\n      isStructured,\n      format: json?.format ?? (isStructured ? \"table_row\" : \"free_text\"),\n      extractor: \"conversion_fallback\",\n      source,\n      data: payload,\n      raw: null,      // REGLA 2: Limpieza total\n      rawData: null   // REGLA 2: Limpieza total\n    }\n  });\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2480,
        912
      ],
      "name": "Code in JavaScript6",
      "id": "a9626a85-6c8a-4376-8a50-c4ae70bd296f"
    },
    {
      "parameters": {
        "operation": "download",
        "fileId": {
          "__rl": true,
          "value": "={{$json.id}}",
          "mode": "id"
        },
        "options": {
          "binaryPropertyName": "data",
          "googleFileConversion": {
            "conversion": {}
          }
        }
      },
      "type": "n8n-nodes-base.googleDrive",
      "typeVersion": 3,
      "position": [
        1952,
        912
      ],
      "name": "Download file NEEDS_CONVERSION",
      "id": "e83d66f0-7b7b-439d-a244-53bd86f7e992"
    },
    {
      "parameters": {
        "operation": "download",
        "fileId": {
          "__rl": true,
          "value": "={{$json.id}}",
          "mode": "id"
        },
        "options": {
          "binaryPropertyName": "data"
        }
      },
      "type": "n8n-nodes-base.googleDrive",
      "typeVersion": 3,
      "position": [
        1952,
        752
      ],
      "name": "Download file BINARIO",
      "id": "a3af56ff-1258-476a-bedb-9cde30d3b951"
    },
    {
      "parameters": {
        "operation": "download",
        "fileId": {
          "__rl": true,
          "value": "={{$json.id}}",
          "mode": "id"
        },
        "options": {
          "binaryPropertyName": "data"
        }
      },
      "type": "n8n-nodes-base.googleDrive",
      "typeVersion": 3,
      "position": [
        1952,
        592
      ],
      "name": "Download file XLSX",
      "id": "c7f912ce-2fa4-4b25-98ec-ed48cc634bdd"
    },
    {
      "parameters": {
        "operation": "download",
        "fileId": {
          "__rl": true,
          "value": "={{$json.id}}",
          "mode": "id"
        },
        "options": {
          "binaryPropertyName": "data"
        }
      },
      "type": "n8n-nodes-base.googleDrive",
      "typeVersion": 3,
      "position": [
        1952,
        432
      ],
      "name": "Download file XLS",
      "id": "a0c26de0-972f-48b9-9b6a-bfe34ca3be25"
    },
    {
      "parameters": {
        "operation": "download",
        "fileId": {
          "__rl": true,
          "value": "={{$json.id}}",
          "mode": "id"
        },
        "options": {
          "binaryPropertyName": "data"
        }
      },
      "type": "n8n-nodes-base.googleDrive",
      "typeVersion": 3,
      "position": [
        1952,
        272
      ],
      "name": "Download file ODS",
      "id": "2f5cc311-af97-4fba-a0cd-9d286e958c48"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": true,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    },
                    "id": "be636fb2-a5f4-40d9-a441-cf0390bbf368"
                  }
                ],
                "combinator": "and"
              },
              "renameOutput": true,
              "outputKey": "=structured"
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "50a4c535-7001-403b-8216-fbafd7a46c70",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": false,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        2672,
        112
      ],
      "name": "Switch3",
      "id": "dda59334-6cbe-49ad-b201-042e87b90b8a"
    },
    {
      "parameters": {
        "operation": "download",
        "fileId": {
          "__rl": true,
          "value": "={{$json.id}}",
          "mode": "id"
        },
        "options": {
          "binaryPropertyName": "data"
        }
      },
      "type": "n8n-nodes-base.googleDrive",
      "typeVersion": 3,
      "position": [
        1952,
        112
      ],
      "name": "Download file XML",
      "id": "b8a80764-9c34-498e-9b7d-cc94a76ae8dd"
    },
    {
      "parameters": {
        "operation": "download",
        "fileId": {
          "__rl": true,
          "value": "={{$json.id}}",
          "mode": "id"
        },
        "options": {
          "binaryPropertyName": "data"
        }
      },
      "type": "n8n-nodes-base.googleDrive",
      "typeVersion": 3,
      "position": [
        1952,
        -64
      ],
      "name": "Download file HTML",
      "id": "b8c4e7c3-7d6b-4046-b5b4-644b10a7b311"
    },
    {
      "parameters": {
        "operation": "download",
        "fileId": {
          "__rl": true,
          "value": "={{$json.id}}",
          "mode": "id"
        },
        "options": {
          "binaryPropertyName": "data"
        }
      },
      "type": "n8n-nodes-base.googleDrive",
      "typeVersion": 3,
      "position": [
        1952,
        -240
      ],
      "name": "Download file RTF",
      "id": "c24de64d-ffeb-4a96-a9e2-22f4e1bd9288",
      "disabled": true
    },
    {
      "parameters": {
        "operation": "download",
        "fileId": {
          "__rl": true,
          "value": "={{$json.id}}",
          "mode": "id"
        },
        "options": {
          "binaryPropertyName": "data"
        }
      },
      "type": "n8n-nodes-base.googleDrive",
      "typeVersion": 3,
      "position": [
        1952,
        -400
      ],
      "name": "Download file PDF",
      "id": "cb81cee7-6690-4f0b-afc2-68bd90d6eaa8"
    },
    {
      "parameters": {
        "operation": "download",
        "fileId": {
          "__rl": true,
          "value": "={{$json.id}}",
          "mode": "id"
        },
        "options": {
          "binaryPropertyName": "data"
        }
      },
      "type": "n8n-nodes-base.googleDrive",
      "typeVersion": 3,
      "position": [
        1952,
        -560
      ],
      "name": "Download file TEXT FILE",
      "id": "cee961ff-38f6-4863-af7f-5aba840e6ae1"
    },
    {
      "parameters": {
        "operation": "download",
        "fileId": {
          "__rl": true,
          "value": "={{$json.id}}",
          "mode": "id"
        },
        "options": {
          "binaryPropertyName": "data"
        }
      },
      "type": "n8n-nodes-base.googleDrive",
      "typeVersion": 3,
      "position": [
        1952,
        -720
      ],
      "name": "Download file JSON",
      "id": "31ace022-0daa-4ad6-9754-a3672ddad9fb"
    },
    {
      "parameters": {
        "operation": "download",
        "fileId": {
          "__rl": true,
          "value": "={{$json.id}}",
          "mode": "id"
        },
        "options": {
          "binaryPropertyName": "data"
        }
      },
      "type": "n8n-nodes-base.googleDrive",
      "typeVersion": 3,
      "position": [
        1952,
        -880
      ],
      "name": "Download file CSV",
      "id": "27dbbaf1-a920-4b9e-9ec9-30ad9b7028ff"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\n\nfor (const item of $input.all()) {\n  const json = item.json;\n  \n  // Extraer payload del campo 'data' dejado por el Code 1\n  let payload = json?.data ?? null;\n\n  // Metadata\n  let meta = json?.source ?? null;\n  if (!meta) {\n    try {\n      meta = $('Download file XML').itemMatching(item).json;\n    } catch (e) {\n      meta = $('Download file XML').first().json;\n    }\n  }\n\n  const source = {\n    fileId: meta?.fileId ?? meta?.id ?? null,\n    fileName: meta?.fileName ?? meta?.name ?? null,\n    clientFolder: meta?.clientFolder ?? 'Sin Cliente',\n    extractor: 'xml_extractor',\n    route: meta?.route ?? null\n  };\n\n  // Validación de contenido\n  if (!payload || Object.keys(payload).length === 0) {\n    out.push({\n      json: {\n        isStructured: false,\n        reason: json?.reason ?? 'invalid_or_missing_payload',\n        source,\n        data: {},\n        raw: null,\n        rawData: null\n      }\n    });\n    continue;\n  }\n\n  // Salida Normalizada y Ligera\n  out.push({\n    json: {\n      isStructured: json?.isStructured ?? true,\n      format: json?.format ?? 'xml_record',\n      extractor: 'xml_extractor',\n      source,\n      data: payload,\n      raw: null,      // <-- REGLA 2: Limpieza total de strings pesados\n      rawData: null   // <-- REGLA 2: Limpieza total de strings pesados\n    }\n  });\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2480,
        112
      ],
      "name": "Code in JavaScript5",
      "id": "98216fe6-1720-4e0b-ac6e-eab4b2e2c08e"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "34da3334-a13c-4a10-902b-41b7a9fa0ca5",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": true,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "ef2e3525-17ac-4042-8c54-96fe8d0c4077",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": false,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        2672,
        -64
      ],
      "name": "Switch2",
      "id": "7a989b10-642b-4960-acb4-5524ed00d834"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\n\nfor (const item of $input.all()) {\n  const json = item.json;\n  \n  // 1. Detectar si es estructurado (usamos comparación estricta)\n  const isStructured = json?.isStructured === true;\n\n  // 2. Extraer el payload del campo 'data' (donde el Code 1 dejó la info)\n  let payload = json?.data || null;\n\n  // 3. Obtener Metadata del archivo original\n  let meta = json?.source ?? null;\n  if (!meta) {\n    try {\n      meta = $('Download file HTML').itemMatching(item).json;\n    } catch (e) {\n      meta = $('Download file HTML').first().json;\n    }\n  }\n\n  const source = {\n    fileId: meta?.fileId ?? meta?.id ?? null,\n    fileName: meta?.fileName ?? meta?.name ?? null,\n    clientFolder: meta?.clientFolder ?? \"Sin Cliente\",\n    extractor: \"html_mixed\",\n    route: meta?.route ?? null\n  };\n\n  // 4. Validación de seguridad\n  if (!payload || (typeof payload === 'object' && Object.keys(payload).length === 0)) {\n    out.push({\n      json: {\n        isStructured: false,\n        reason: json?.reason ?? \"empty_or_invalid_payload\",\n        source,\n        data: {},\n        raw: null,\n        rawData: null\n      }\n    });\n    continue;\n  }\n\n  // 5. Construcción de salida estandarizada (REGLA 2: No incluir rawData)\n  out.push({\n    json: {\n      isStructured,\n      reason: isStructured ? null : (json?.reason ?? \"free_text\"),\n      format: json?.format ?? (isStructured ? \"structured_row\" : \"free_text\"),\n      extractor: \"html_mixed\",\n      source,\n      data: payload, // Aquí viajan los campos (id, cliente, nombre, etc.)\n      raw: null,      // Limpieza de memoria\n      rawData: null   // Limpieza de memoria\n    }\n  });\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2480,
        -64
      ],
      "name": "Code in JavaScript4",
      "id": "93e9f473-0a56-4adb-9466-ec86f09d08c6"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": true,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    },
                    "id": "31dbbae9-7c00-41c8-b5a9-878b26bdc12a"
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "185edfee-9e4a-4457-a187-4f2c683be41c",
                    "leftValue": "={{ $json.isStructured }}",
                    "rightValue": false,
                    "operator": {
                      "type": "boolean",
                      "operation": "equals"
                    }
                  }
                ],
                "combinator": "and"
              },
              "renameOutput": true,
              "outputKey": "=unstructured"
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        2672,
        -240
      ],
      "name": "Switch1",
      "id": "18a9993e-57df-4a75-94fb-269a80735b01",
      "disabled": true
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst items = $items();\nconst out = [];\n\n// separadores que consideramos como válidos para tablas\nconst separators = [\",\",\";\",\"\\t\",\"|\"];\n\n// palabras/fragmentos usuales de estilo/ruido que filtramos\nconst styleNoise = [\n  \"normal\",\"heading\",\"title\",\"subtitle\",\"table\",\"default paragraph font\",\n  \"normal table\",\"asp\",\"aspose\",\"font\",\"times new roman\",\"symbol\",\"arial\"\n];\n\n// helper: normalizar nombre de columna (slug)\nfunction normalizeHeader(h, idx) {\n  if (!h) return `col${idx+1}`;\n  const s = h.toString().trim()\n    .replace(/[:;]$/,'')             // quitar ':' o ';' al final\n    .replace(/[^\\wáéíóúñÑüÜ\\s-]/g, '')// quitar chars raros\n    .trim()\n    .toLowerCase()\n    .replace(/\\s+/g, '_');           // espacios -> underscore\n  return s || `col${idx+1}`;\n}\n\n// numeric parser (una sola función)\nfunction parseNumber(v) {\n  if (v === undefined || v === null) return null;\n  const s0 = v.toString().trim();\n  if (s0 === \"\") return null;\n  const s = s0;\n\n  if (/^\\d{1,3}(\\.\\d{3})+,\\d+$/.test(s))\n    return Number(s.replace(/\\./g,\"\").replace(\",\",\".\"));\n\n  if (/^\\d{1,3}(,\\d{3})+(\\.\\d+)?$/.test(s))\n    return Number(s.replace(/,/g,\"\"));\n\n  if (/^\\d+(\\.\\d{3})+$/.test(s))\n    return Number(s.replace(/\\./g,\"\"));\n\n  if (/^\\d+,\\d+$/.test(s))\n    return Number(s.replace(\",\",\".\"));\n\n  if (!isNaN(s)) return Number(s);\n  return s;\n}\n\n// detecta si una línea es \"ruido de estilo\" puro (sin datos útiles)\nfunction isStyleLine(line) {\n  if (!line) return true;\n  const low = line.toLowerCase().trim();\n  // si tiene dígitos o separadores, probablemente no sea ruido\n  if (/[0-9]/.test(low) || /[,\\t;|]/.test(low)) return false;\n  // líneas muy cortas (1-2 chars) son ruido\n  if (low.length < 3) return true;\n  for (const kw of styleNoise) {\n    if (low.includes(kw)) {\n      // si la línea también contiene separador o número, la dejamos\n      if (/[0-9]/.test(low) || /[,\\t;|]/.test(low)) return false;\n      return true;\n    }\n  }\n  // si la línea contiene solo palabras comunes sin separadores, la consideramos no útil\n  // pero permitimos si contiene al menos 2 palabras separadas por espacio y no es sólo estilo\n  return false;\n}\n\n// intenta encontrar el índice de header real (mejor candidato) buscando consistencia\nfunction findHeaderIndex(rows) {\n  const maxHeaderScan = Math.min(3, Math.max(0, rows.length - 2));\n  for (let hi = 0; hi <= maxHeaderScan; hi++) {\n    const header = rows[hi];\n    if (!header) continue;\n    const colCount = header.length;\n    if (colCount < 2) continue;\n\n    // descartar header si muchas celdas parecen estilo/ruido\n    const styleCells = header.filter(h => {\n      const low = (h||'').toString().toLowerCase();\n      return styleNoise.some(kw => low.includes(kw));\n    }).length;\n    if (styleCells / colCount > 0.6) continue; // demasiado ruido en el header\n\n    // contar filas siguientes que mantengan la misma cantidad de columnas\n    let matches = 0;\n    let nonEmptyMatches = 0;\n    for (let r = hi + 1; r < Math.min(rows.length, hi + 8); r++) {\n      if (!rows[r]) continue;\n      if (rows[r].length === colCount) {\n        matches++;\n        // contar filas que tienen al menos 1 celda con dato (no vacío)\n        if (rows[r].some(c => (c||'').toString().trim().length > 0)) nonEmptyMatches++;\n      }\n    }\n\n    // condiciones para aceptar este header:\n    // - al menos 1 fila siguiente con misma cantidad de columnas\n    // - y no ser un header con >60% de celdas \"ruidosas\"\n    if (matches >= 1 && nonEmptyMatches >= 1) return hi;\n  }\n  return null;\n}\n\n// -------------------- main --------------------\nfor (const item of items) {\n  let text = (item.json.text || \"\").toString();\n\n  if (!text.trim()) {\n    out.push({ json: { isStructured:false, reason: \"empty\" }});\n    continue;\n  }\n\n  // si es RTF, limpiar\n  if (text.startsWith(\"{\\\\rtf\")) {\n    let cleaned = text\n      .replace(/\\r\\n/g, \"\\n\")\n      .replace(/\\\\tab/g, \"\\t\")\n      .replace(/\\\\par[d]?/g, \"\\n\")\n      .replace(/\\\\'[0-9a-fA-F]{2}/g, \"\")\n      // eliminar bloques completos que suelen traer ruido\n      .replace(/\\{\\\\fonttbl[\\s\\S]*?\\}/gi, \"\")\n      .replace(/\\{\\\\colortbl[\\s\\S]*?\\}/gi, \"\")\n      .replace(/\\{\\\\stylesheet[\\s\\S]*?\\}/gi, \"\")\n      .replace(/\\{\\\\info[\\s\\S]*?\\}/gi, \"\")\n      // remover comandos con asterisco y control words largos\n      .replace(/\\\\\\*\\\\?[a-zA-Z0-9_-]+/g, \"\")\n      .replace(/\\\\[a-zA-Z]+\\d* ?/g, \"\")\n      .replace(/[{}]/g, \"\")\n      .replace(/\\n{2,}/g, \"\\n\")\n      .trim();\n\n    // convertir ciertos patrones \"Heading 1;\" quedará como \"Heading 1\" -> quitamos si es solo estilo\n    cleaned = cleaned.split(\"\\n\").map(l => {\n      const s = l.trim();\n      // si la línea termina en ';' y no tiene separadores, quitar el ';'\n      if (s.endsWith(\";\") && !/[,\\t;|]/.test(s)) return s.replace(/;$/, '').trim();\n      return s;\n    }).join(\"\\n\");\n\n    // eliminar líneas que son puro estilo (ej: \"Normal\", \"Heading 1\", etc.)\n    let linesTemp = cleaned.split(\"\\n\").map(l=>l.trim()).filter(Boolean);\n    linesTemp = linesTemp.filter(l => {\n      // si la línea parece estilo (según isStyleLine) y NO contiene separadores ni dígitos → quitarla\n      if (isStyleLine(l) && !/[,\\t;|]/.test(l) && !/\\d/.test(l)) return false;\n      return true;\n    });\n\n    cleaned = linesTemp.join(\"\\n\").trim();\n\n    // si después de limpiar no hay separadores probables, marcar como rtf sin datos tabulares\n    if (!cleaned.includes(\"\\t\") && !cleaned.includes(\";\") && !cleaned.includes(\",\")) {\n      out.push({\n        json: {\n          isStructured: false,\n          reason: \"rtf_markup_detected\",\n          action: \"treat_as_plain_text\",\n          rawPreview: text.slice(0,150)\n        }\n      });\n      continue;\n    }\n\n    text = cleaned;\n  }\n\n  // normal flow: dividir en líneas\n  const lines = text.replace(/\\r\\n/g,\"\\n\").split(\"\\n\").map(l => l.trim()).filter(Boolean);\n\n  // intentar detectar mejor separador usando varias líneas\n  function findBestSeparator(linesToCheck) {\n    const scores = {};\n    for (const s of separators) scores[s] = 0;\n    const sampleCount = Math.min(linesToCheck.length, 8);\n    for (let i = 0; i < sampleCount; i++) {\n      const line = linesToCheck[i] || \"\";\n      for (const s of separators) {\n        scores[s] += (line.split(s).length - 1);\n      }\n    }\n    const entries = Object.entries(scores).sort((a,b)=>b[1]-a[1]);\n    return entries[0][1] > 0 ? entries[0][0] : null;\n  }\n\n  const sep = findBestSeparator(lines);\n\n  if (!sep) {\n    out.push({ json: { isStructured:false, reason:\"free_text\", raw:text }});\n    continue;\n  }\n\n  const rows = lines.map(l => l.split(sep).map(v => v.trim()));\n\n  // buscar header real (puede no ser la primera línea)\n  const headerIndex = findHeaderIndex(rows);\n  if (headerIndex === null) {\n    out.push({ json: { isStructured:false, reason:\"inconsistent_table\", raw:text }});\n    continue;\n  }\n\n  const headerRow = rows[headerIndex];\n  const dataRows = rows.slice(headerIndex+1).filter(r => r.length === headerRow.length);\n\n  if (dataRows.length === 0) {\n    out.push({ json: { isStructured:false, reason:\"no_data_rows\", raw:text }});\n    continue;\n  }\n\n  // normalizar headers y construir objetos\n  const headers = headerRow.map((h,i)=>normalizeHeader(h,i));\n  const data = dataRows.map(r=>{\n    const o = {};\n    headers.forEach((hh,i)=>{\n      o[hh] = parseNumber(r[i]);\n    });\n    return o;\n  });\n\n  out.push({\n    json: {\n      isStructured:true,\n      format: \"table\",\n      headerIndex,\n      headers,\n      data\n    }\n  });\n}\n\nreturn out;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2480,
        -240
      ],
      "name": "Code in JavaScript3",
      "id": "2d46f859-8382-44dc-ba17-3975f68caa66",
      "disabled": true
    },
    {
      "parameters": {
        "url": "=https://www.googleapis.com/drive/v3/files/{{$json.id}}?alt=media",
        "authentication": "predefinedCredentialType",
        "nodeCredentialType": "googleDriveOAuth2Api",
        "options": {
          "response": {
            "response": {
              "responseFormat": "file"
            }
          }
        }
      },
      "type": "n8n-nodes-base.httpRequest",
      "typeVersion": 4.3,
      "position": [
        2128,
        752
      ],
      "name": "HTTP Request1",
      "id": "bb3cb1af-52dc-4e05-9071-3f390bee90f4"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst out = [];\n\nfunction parseValue(value) {\n  if (value === undefined || value === null) return null;\n  const s = value.toString().trim();\n  if (s === \"\") return null;\n  if (!/[0-9]/.test(s)) return s;\n  if (/^\\d{1,3}(\\.\\d{3})+,\\d+$/.test(s)) return Number(s.replace(/\\./g, \"\").replace(\",\", \".\"));\n  if (/^\\d{1,3}(,\\d{3})+(\\.\\d+)?$/.test(s)) return Number(s.replace(/,/g, \"\"));\n  if (/^\\d+(\\.\\d{3})+$/.test(s)) return Number(s.replace(/\\./g, \"\"));\n  if (/^\\d+,\\d+$/.test(s)) return Number(s.replace(\",\", \".\"));\n  if (!isNaN(s)) return Number(s);\n  return s;\n}\n\nfunction mergeNumericFragments(tokens, sep) {\n  if (sep !== ',') return tokens;\n  const outArr = [];\n  let i = 0;\n  while (i < tokens.length) {\n    const t = tokens[i];\n    if (/^\\d{1,3}$/.test(t) && i + 1 < tokens.length && /^\\d{1,3}$/.test(tokens[i+1])) {\n      let j = i + 1;\n      while (j < tokens.length && /^\\d{1,3}$/.test(tokens[j])) j++;\n      outArr.push(tokens.slice(i, j).join(','));\n      i = j;\n    } else {\n      outArr.push(t);\n      i++;\n    }\n  }\n  return outArr;\n}\n\nfunction resolveMetaForItem(item) {\n  if (item.json?.source) return item.json.source;\n  try { return $('Download file BINARIO').itemMatching(item).json; } catch (e) {\n    try { return $('Download file BINARIO').first().json; } catch (e2) { return {}; }\n  }\n}\n\nfor (const item of $input.all()) {\n  const isStructured = !!item.json?.isStructured;\n  const payload = isStructured ? item.json?.data : (item.json?.data?.content ?? null);\n\n  const meta = resolveMetaForItem(item) || {};\n  const source = {\n    fileId: meta?.fileId ?? meta?.id ?? null,\n    fileName: meta?.fileName ?? meta?.name ?? null,\n    clientFolder: meta?.clientFolder ?? \"Sin Cliente\",\n    extractor: \"binary_text\",\n    route: meta?.route ?? null\n  };\n\n  if (!payload || (typeof payload === 'object' && Object.keys(payload).length === 0)) {\n    out.push({ json: { isStructured: false, reason: \"empty_payload\", source, data: {}, raw: null, rawData: null } });\n    continue;\n  }\n\n  // Si ya venía estructurado del Code 1\n  if (isStructured) {\n    out.push({\n      json: {\n        isStructured: true,\n        format: item.json?.format ?? \"key_value_multiline\",\n        extractor: source.extractor,\n        source,\n        data: payload,\n        raw: null,      // <-- REGLA 2: Limpieza total\n        rawData: null   // <-- REGLA 2: Limpieza total\n      }\n    });\n    continue;\n  }\n\n  // Lógica para intentar estructurar lo que venía como texto libre (CSV-like)\n  const text = payload.toString().replace(/\\r\\n/g, \"\\n\").trim();\n  const lines = text.split(\"\\n\").map(l => l.trim()).filter(l => l.length > 0);\n\n  // Heurística narrativa\n  const wordCount = text.split(/\\s+/).length;\n  if (wordCount > 20 && /[.!?]/.test(text)) {\n    out.push({ json: { isStructured: false, reason: \"free_text_detected\", extractor: source.extractor, source, data: { content: text }, raw: null, rawData: null } });\n    continue;\n  }\n\n  const candidates = [\",\", \";\", \"\\t\", \"|\"];\n  let bestSep = null, maxCount = -1;\n  for (const sep of candidates) {\n    const count = (lines[0].split(sep).length - 1);\n    if (count > maxCount) { maxCount = count; bestSep = sep; }\n  }\n\n  if (!bestSep || maxCount === 0) {\n    out.push({ json: { isStructured: false, reason: \"no_structure_found\", extractor: source.extractor, source, data: { content: text }, raw: null, rawData: null } });\n    continue;\n  }\n\n  const rows = lines.map(l => l.split(bestSep).map(v => v.trim()));\n  const processedRows = (bestSep === ',') ? rows.map(r => mergeNumericFragments(r, bestSep)) : rows;\n\n  // Key:Value Inline\n  if (processedRows.length === 1 && processedRows[0].length >= 2 && processedRows[0].length % 2 === 0) {\n    const obj = {};\n    for (let i = 0; i < processedRows[0].length; i += 2) {\n      obj[processedRows[0][i] || `col${i}`] = parseValue(processedRows[0][i + 1]);\n    }\n    out.push({ json: { isStructured: true, format: \"key_value_inline\", extractor: source.extractor, source, data: obj, raw: null, rawData: null } });\n    continue;\n  }\n\n  // Tabular\n  if (processedRows.length >= 2) {\n    const headers = processedRows[0].map((h, i) => (h || `col${i+1}`).toString().trim());\n    processedRows.slice(1).forEach(values => {\n      const rowObj = {};\n      headers.forEach((h, i) => { rowObj[h] = parseValue(values[i]); });\n      out.push({ json: { isStructured: true, format: \"tabular_row\", extractor: source.extractor, source, data: rowObj, raw: null, rawData: null } });\n    });\n    continue;\n  }\n\n  out.push({ json: { isStructured: false, reason: \"unknown_format\", extractor: source.extractor, source, data: { content: text }, raw: null, rawData: null } });\n}\n\nreturn out;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        2480,
        752
      ],
      "name": "Code in JavaScript2",
      "id": "9ad777ab-4102-4eea-8576-725871a4b96e"
    },
    {
      "parameters": {
        "operation": "xlsx",
        "options": {}
      },
      "type": "n8n-nodes-base.extractFromFile",
      "typeVersion": 1.1,
      "position": [
        2320,
        592
      ],
      "name": "Extract from File8",
      "id": "5ab1db07-2d28-4759-91e0-622db4fa30da"
    },
    {
      "parameters": {
        "operation": "xls",
        "options": {}
      },
      "type": "n8n-nodes-base.extractFromFile",
      "typeVersion": 1.1,
      "position": [
        2320,
        432
      ],
      "name": "Extract from File7",
      "id": "3755dff5-ba25-40c5-be46-d56cc92f1641"
    },
    {
      "parameters": {
        "operation": "text",
        "destinationKey": "text",
        "options": {}
      },
      "type": "n8n-nodes-base.extractFromFile",
      "typeVersion": 1.1,
      "position": [
        2224,
        -240
      ],
      "name": "Extract from File4",
      "id": "62c00cba-254d-4b24-86c8-1a8788166e5e",
      "disabled": true
    },
    {
      "parameters": {
        "numberInputs": 6
      },
      "type": "n8n-nodes-base.merge",
      "typeVersion": 3.2,
      "position": [
        3200,
        -496
      ],
      "name": "Merge1",
      "id": "aaa2a881-58cc-44c2-9941-ed9f868fd0af"
    },
    {
      "parameters": {
        "operation": "xlsx",
        "options": {
          "fileName": "={{$node[\"Loop Over Items1\"].json[\"client\"]}}.xlsx"
        }
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        4912,
        -672
      ],
      "id": "3c536128-c7dd-43ec-857e-d18752faaefe",
      "name": "Convert to File4",
      "executeOnce": false
    },
    {
      "parameters": {
        "content": "unificacion de datos\n"
      },
      "type": "n8n-nodes-base.stickyNote",
      "position": [
        3488,
        -32
      ],
      "typeVersion": 1,
      "id": "0603a0ba-7280-466d-8c23-8bc6d525f330",
      "name": "Sticky Note"
    },
    {
      "parameters": {
        "conditions": {
          "options": {
            "caseSensitive": true,
            "leftValue": "",
            "typeValidation": "strict",
            "version": 3
          },
          "conditions": [
            {
              "id": "7cba25cf-d305-4a12-8904-4e4bad7005bb",
              "leftValue": "={{ $json.client }}",
              "rightValue": "",
              "operator": {
                "type": "string",
                "operation": "notEmpty",
                "singleValue": true
              }
            }
          ],
          "combinator": "and"
        },
        "options": {}
      },
      "type": "n8n-nodes-base.filter",
      "typeVersion": 2.3,
      "position": [
        3744,
        32
      ],
      "id": "6ddfcbb1-9793-49ce-bf02-01952f69e082",
      "name": "Filter"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst items = $input.all();\n\n// util helpers\nfunction removeAccents(s){ return s ? s.normalize(\"NFD\").replace(/[\\u0300-\\u036f]/g,\"\") : s; }\nfunction normalizeKey(k){ return removeAccents(String(k||\"\").toLowerCase().trim()).replace(/\\s+/g,\"_\").replace(/[^a-z0-9_]/g,\"\"); }\nfunction normalizeVal(v){ return removeAccents(String(v||\"\").toLowerCase().trim()).replace(/\\s+/g,\" \").replace(/\\s*[:\\-]\\s*/g,\":\"); }\nfunction onlyDigits(s){ return String(s||\"\").replace(/\\D+/g,\"\"); }\nfunction parsePossibleBlock(raw){\n  if(!raw) return {};\n  if(typeof raw === \"object\") return raw;\n  if(typeof raw !== \"string\") return raw;\n  const lines = raw.split(/\\r?\\n/).map(l=>l.trim()).filter(Boolean);\n  const out = {};\n  for(const line of lines){\n    const idx = line.indexOf(\":\");\n    if(idx > -1) out[line.slice(0,idx).trim()] = line.slice(idx+1).trim();\n    else out[\"line\"] = (out[\"line\"] ? out[\"line\"] + \" \" : \"\") + line;\n  }\n  return out;\n}\n\nconst concepts = {\n  identity: [\"id\",\"cedula\",\"identificacion\",\"identificación\",\"dni\",\"nit\",\"ruc\",\"pasaporte\"],\n  email: [\"email\",\"correo\",\"mail\"],\n  name: [\"nombres\",\"nombre\",\"name\"]\n};\nfunction isIdentityKeyNorm(normKey){\n  const ids = concepts.identity.map(k => normalizeKey(k));\n  return ids.some(idk => normKey.includes(idk));\n}\n\nconst priorityMap = { \"archivoA.csv\": 1, \"archivoB.csv\": 2 }; // ajusta nombres reales\nfunction getPriority(fileName){ return priorityMap[fileName] || 99; }\n\n// --- FIRST PASS: parsear filas y recolectar columnas por archivo/cliente ---\nconst temp = [];\nconst filesByClient = {};\nconst canonicalByClient = {};\n\nfor(const item of items){\n  const json = item.json;\n  if(json.audit || !json.client) continue;\n  const client = json.client;\n  const fileName = json.fileName || \"unknown\";\n  const filePriority = getPriority(fileName);\n\n  if(!filesByClient[client]) filesByClient[client] = {};\n  if(!filesByClient[client][fileName]) filesByClient[client][fileName] = new Set();\n  if(!canonicalByClient[client]) canonicalByClient[client] = {};\n\n  let rawRow = json.data || {};\n  if(typeof rawRow === \"string\") rawRow = parsePossibleBlock(rawRow);\n\n  const processedRow = {};\n  const normKeysSet = new Set();\n  for(const k of Object.keys(rawRow)){\n    const normK = normalizeKey(k);\n    normKeysSet.add(normK);\n    filesByClient[client][fileName].add(normK);\n    if(!canonicalByClient[client][normK]) canonicalByClient[client][normK] = k;\n    const officialKey = canonicalByClient[client][normK];\n    processedRow[officialKey] = rawRow[k];\n  }\n\n  temp.push({ client, fileName, filePriority, processedRow, normKeysSet });\n}\n\n// --- CALCULAR CANDIDATE KEYS por cliente (aparecen en más de un archivo) ---\nconst candidateKeysByClient = {};\nfor(const client of Object.keys(filesByClient)){\n  const mapKeyToFiles = {};\n  for(const fileName of Object.keys(filesByClient[client])){\n    for(const normK of filesByClient[client][fileName]){\n      if(!mapKeyToFiles[normK]) mapKeyToFiles[normK] = new Set();\n      mapKeyToFiles[normK].add(fileName);\n    }\n  }\n  candidateKeysByClient[client] = new Set();\n  for(const normK of Object.keys(mapKeyToFiles)){\n    if(mapKeyToFiles[normK].size > 1) candidateKeysByClient[client].add(normK);\n  }\n}\n\n// --- SECOND PASS: merges usando candidate keys, marcando _matched cuando se hace merge ---\nconst resultsByClient = {};\nfor(const record of temp){\n  const { client, fileName, filePriority, processedRow, normKeysSet } = record;\n  if(!resultsByClient[client]){\n    resultsByClient[client] = { client, data: [], _indices: {}, _meta: { extractors: new Set(), files: new Set(), maxCols: 0 } };\n  }\n  const g = resultsByClient[client];\n  g._meta.files.add(fileName);\n\n  const candidateKeys = Array.from(candidateKeysByClient[client] || []);\n  candidateKeys.sort((a,b) => (isIdentityKeyNorm(a) ? -1 : 0) - (isIdentityKeyNorm(b) ? -1 : 0));\n  const candidateKeysSet = new Set(candidateKeys);\n\n  function getValForKey(normKey){\n    const officialKey = canonicalByClient[client][normKey];\n    if(!officialKey) return null;\n    const val = processedRow[officialKey];\n    if(val === undefined || val === null || String(val).trim() === \"\") return null;\n    if(isIdentityKeyNorm(normKey)) { const digits = onlyDigits(String(val)); return digits || null; }\n    return normalizeVal(val);\n  }\n\n  let matchIndex = -1;\n  for(const normK of candidateKeys){\n    const val = getValForKey(normK);\n    if(!val) continue;\n    const idxKey = `k:${normK}:${val}`;\n    if(g._indices[idxKey] !== undefined){\n      matchIndex = g._indices[idxKey];\n      break;\n    }\n  }\n\n  if(matchIndex === -1 && candidateKeys.length === 0){\n    for(const normK of Object.keys(canonicalByClient[client] || {})){\n      if(isIdentityKeyNorm(normK)){\n        const val = getValForKey(normK);\n        if(val){\n          const idxKey = `k:${normK}:${val}`;\n          if(g._indices[idxKey] !== undefined){ matchIndex = g._indices[idxKey]; break; }\n        }\n      }\n    }\n  }\n\n  if(matchIndex > -1){\n    // MERGE: marcar existing como matched\n    const existing = g.data[matchIndex];\n    existing._matched = true; // <- aquí indicamos que la fila existing sí fue emparejada\n    const existingPriority = existing._sourcePriority || 99;\n    const allowOverwrite = filePriority < existingPriority;\n    const conflicts = {};\n    for(const officialKey of Object.keys(processedRow)){\n      const newVal = processedRow[officialKey];\n      if(newVal !== undefined && newVal !== null && String(newVal).trim() !== \"\"){\n        const existingVal = existing[officialKey];\n        if(existingVal === undefined || existingVal === null || String(existingVal).trim() === \"\"){\n          existing[officialKey] = newVal;\n        } else {\n          const exN = normalizeVal(existingVal);\n          const newN = normalizeVal(newVal);\n          if(exN !== newN){\n            if(allowOverwrite){\n              conflicts[officialKey] = existing[officialKey];\n              existing[officialKey] = newVal;\n            } else {\n              conflicts[officialKey] = newVal;\n            }\n          }\n        }\n      }\n    }\n    if(Object.keys(conflicts).length){\n      let cur = {};\n      try { if(existing['_conflictos_o_extras']) cur = JSON.parse(existing['_conflictos_o_extras']); } catch(e){}\n      existing['_conflictos_o_extras'] = JSON.stringify({...cur, ...conflicts});\n    }\n    if(allowOverwrite) existing._sourcePriority = filePriority;\n    g._meta.maxCols = Math.max(g._meta.maxCols, Object.keys(existing).length);\n  } else {\n    // CREATE: marcar _matched = false (aún no fue emparejada)\n    const newRow = { ...processedRow };\n    newRow._matched = false;\n    newRow._sourcePriority = filePriority;\n    const newIndex = g.data.push(newRow) - 1;\n\n    // indexar por cada candidateKey presente\n    for(const normK of candidateKeys){\n      const val = getValForKey(normK);\n      if(val){\n        const idxKey = `k:${normK}:${val}`;\n        g._indices[idxKey] = newIndex;\n      }\n    }\n    if(candidateKeys.length === 0){\n      for(const normK of Object.keys(canonicalByClient[client] || {})){\n        if(isIdentityKeyNorm(normK)){\n          const val = getValForKey(normK);\n          if(val){\n            const idxKey = `k:${normK}:${val}`;\n            g._indices[idxKey] = newIndex;\n          }\n        }\n      }\n    }\n    g._meta.maxCols = Math.max(g._meta.maxCols, Object.keys(newRow).length);\n  }\n}\n\n// --- FINAL: solo agregar No_coincidencia a filas que NUNCA fueron match ( _matched === false ) ---\nconst results = [];\nfor(const clientName of Object.keys(resultsByClient)){\n  const g = resultsByClient[clientName];\n  const candidateKeys = Array.from(candidateKeysByClient[clientName] || []);\n  const candidateKeysSet = new Set(candidateKeys);\n\n  for(const r of g.data){\n    // si no fue matched -> construimos el objeto No_coincidencia\n    if(r && r._matched === false){\n      const sharedCols = [];\n      const unmatchedMap = {};\n      for(const officialKey of Object.keys(r)){\n        if(officialKey.startsWith(\"_\")) continue; // saltar internos\n        const normK = normalizeKey(officialKey);\n        if(candidateKeysSet.has(normK)) sharedCols.push(officialKey);\n        else unmatchedMap[officialKey] = r[officialKey];\n      }\n      r['No_coincidencia'] = {\n        sharedColumnsPresent: sharedCols,\n        unmatchedColumns: unmatchedMap\n      };\n    }\n    // limpiar flags internas\n    if(r && r._sourcePriority !== undefined) delete r._sourcePriority;\n    if(r && r._matched !== undefined) delete r._matched;\n  }\n\n  const totalRows = g.data.length;\n  const extractorsArr = Array.from(g._meta.extractors || []);\n  let recommendedExt = \"csv\";\n  if(totalRows > 5000) recommendedExt = \"csv\";\n  else if(extractorsArr.includes(\"json\") && g._meta.maxCols < 3) recommendedExt = \"json\";\n  else if(g._meta.maxCols === 1) recommendedExt = \"txt\";\n\n  results.push({\n    json: {\n      client: clientName,\n      summary: {\n        filesProcessed: Array.from(g._meta.files || []),\n        extractorsUsed: extractorsArr,\n        totalRecords: totalRows,\n        recommendedExtension: recommendedExt\n      },\n      data: g.data\n    }\n  });\n}\n\nreturn results;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        3984,
        32
      ],
      "id": "46e25615-3503-47e7-b63b-5f79c381f7df",
      "name": "Code in JavaScript16"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json.summary.recommendedExtension }}",
                    "rightValue": "xlsx",
                    "operator": {
                      "type": "string",
                      "operation": "equals"
                    },
                    "id": "028d409d-e102-4e3c-b415-9f3969116c99"
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "ccd1bc88-708c-4e5f-aa05-204294d571fc",
                    "leftValue": "={{ $json.summary.recommendedExtension }}",
                    "rightValue": "csv",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "ec27a7d4-747a-4cf5-82ce-0bdb6a2d2869",
                    "leftValue": "={{ $json.summary.recommendedExtension }}",
                    "rightValue": "json",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "4c96ca72-6d10-43ab-8420-468ecee141c9",
                    "leftValue": "={{ $json.summary.recommendedExtension }}",
                    "rightValue": "txt",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        4192,
        0
      ],
      "id": "334444d2-7fb9-4960-b956-b13c897402d4",
      "name": "Switch13"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst inputs = $input.all();\nif (!inputs || inputs.length === 0) return [];\n\n// Tomamos el primer ítem que contiene el grupo del cliente\nconst payload = inputs[0].json || {};\n\n/**\n * HELPERS DE UTILIDAD\n * Mantenemos solo lo indispensable para la generación del archivo físico.\n */\nfunction escapeCell(v) {\n  // Preservamos nulos y vacíos como celdas vacías en el TXT\n  if (v === null || v === undefined) return '';\n  const s = String(v);\n  // Escapamos comas y comillas para no romper la estructura plana\n  if (/[\",\\n\\r]/.test(s)) return `\"${s.replace(/\"/g, '\"\"')}\"`;\n  return s;\n}\n\nfunction sanitizeFileName(name) {\n  return name.replace(/[^a-z0-9_\\-\\.]/gi, '_');\n}\n\n// --- 1) Identificación del Cliente ---\nconst clientName = payload.client || (payload.summary && payload.summary.client) || 'client';\n\n// --- 2) Extracción de Filas Crudas ---\nlet rawRows = Array.isArray(payload.data) ? payload.data : [payload.data];\n\n// --- 3) Generar Headers (Fidelidad Total) ---\n// Obtenemos todas las llaves crudas sin normalizar caracteres\nconst seenHeaders = new Set();\nconst headers = [];\nfor (const row of rawRows) {\n  if (row && typeof row === 'object') {\n    for (const k of Object.keys(row)) {\n      // Excluimos columnas de control interno si existen\n      if (k === 'client' || k === 'fileName' || k === 'extractor') continue;\n      if (!seenHeaders.has(k)) {\n        seenHeaders.add(k);\n        headers.push(k);\n      }\n    }\n  }\n}\n\n// --- 4) Construir Contenido TXT ---\nlet content = '';\n\nif (headers.length === 0) {\n  // Fallback si no hay estructura: volcado directo por línea\n  content = rawRows.map(r => (typeof r === 'object' ? JSON.stringify(r) : String(r))).join('\\n');\n} else {\n  // Fila 1: Headers crudos (Mantiene espacios, tildes, mayúsculas)\n  content += headers.join(',') + '\\n';\n  \n  // Filas de datos: Respeta cada valor tal cual vino\n  for (const row of rawRows) {\n    const line = headers.map(h => escapeCell(row[h])).join(',');\n    content += line + '\\n';\n  }\n  \n  if (content.endsWith('\\n')) content = content.slice(0, -1);\n}\n\n// --- 5) Salida para el nodo \"Write Binary File\" o similar ---\nreturn [\n  {\n    json: {\n      client: clientName,\n      data: content,\n      fileName: `${sanitizeFileName(clientName)}.txt`,\n      format: 'txt'\n    }\n  }\n];"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        4560,
        784
      ],
      "id": "617de73a-1c00-4137-8d10-760ed4759656",
      "name": "Code in JavaScript20"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.splitInBatches",
      "typeVersion": 3,
      "position": [
        4576,
        -464
      ],
      "id": "1e0ac169-4021-4c1f-94fe-457b068c16b7",
      "name": "Loop Over Items1"
    },
    {
      "parameters": {
        "amount": 1
      },
      "type": "n8n-nodes-base.wait",
      "typeVersion": 1.1,
      "position": [
        5024,
        -448
      ],
      "id": "edbfb8b8-54be-41c8-a218-0a96fd238681",
      "name": "Wait",
      "webhookId": "e25b2674-0351-405a-9ef6-f306769b40c5"
    },
    {
      "parameters": {
        "jsCode": "const items = $input.all();\nconst output = [];\nconst columnMasterMap = {}; \n\nfor (const item of items) {\n  const input = item.json;\n  let rows = input.data || []; // Aquí viene el array 'data' de tu salida anterior\n  \n  for (const row of rows) {\n    const rowForOutput = {};\n    for (const key of Object.keys(row)) {\n      // Normalizamos la columna para el mapeo visual\n      const normalizedRef = key.toLowerCase().trim();\n      if (!columnMasterMap[normalizedRef]) {\n        columnMasterMap[normalizedRef] = key;\n      }\n      const officialHeader = columnMasterMap[normalizedRef];\n      rowForOutput[officialHeader] = row[key];\n    }\n    output.push({ json: rowForOutput });\n  }\n}\nreturn output;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        4800,
        -448
      ],
      "id": "adc0c03b-60fb-40a3-89ad-341843ab68b6",
      "name": "Code in JavaScript22"
    },
    {
      "parameters": {
        "options": {
          "delimiter": ",",
          "fileName": "={{$node[\"Loop Over Items2\"].json[\"client\"]}}.csv",
          "headerRow": true
        }
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        5056,
        -176
      ],
      "id": "4fa038a3-c996-4128-95a5-17059529f2b7",
      "name": "Convert to File5",
      "executeOnce": false
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.splitInBatches",
      "typeVersion": 3,
      "position": [
        4720,
        16
      ],
      "id": "10f33f3e-9b03-4e0e-9637-fb7c29082153",
      "name": "Loop Over Items2"
    },
    {
      "parameters": {
        "amount": 1
      },
      "type": "n8n-nodes-base.wait",
      "typeVersion": 1.1,
      "position": [
        5168,
        32
      ],
      "id": "16fc390e-8a7b-4864-a4eb-e608dd02efff",
      "name": "Wait1",
      "webhookId": "e25b2674-0351-405a-9ef6-f306769b40c5"
    },
    {
      "parameters": {
        "jsCode": "const items = $input.all();\nconst output = [];\nconst columnMasterMap = {}; \n\nfor (const item of items) {\n  const input = item.json;\n  let rows = input.data || []; // Aquí viene el array 'data' de tu salida anterior\n  \n  for (const row of rows) {\n    const rowForOutput = {};\n    for (const key of Object.keys(row)) {\n      // Normalizamos la columna para el mapeo visual\n      const normalizedRef = key.toLowerCase().trim();\n      if (!columnMasterMap[normalizedRef]) {\n        columnMasterMap[normalizedRef] = key;\n      }\n      const officialHeader = columnMasterMap[normalizedRef];\n      rowForOutput[officialHeader] = row[key];\n    }\n    output.push({ json: rowForOutput });\n  }\n}\nreturn output;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        4944,
        32
      ],
      "id": "35bb1138-8192-4378-a5d3-3300020d9560",
      "name": "Code in JavaScript25"
    },
    {
      "parameters": {
        "operation": "toJson",
        "mode": "each",
        "options": {
          "format": true,
          "encoding": "utf8",
          "fileName": "={{$json.client}}.json"
        }
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        5056,
        288
      ],
      "id": "e9db0329-3fd4-45f4-8100-1e653f6c44a8",
      "name": "Convert to File6",
      "executeOnce": false
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.splitInBatches",
      "typeVersion": 3,
      "position": [
        4720,
        480
      ],
      "id": "5918ce80-bfef-4df7-a106-d934e840ad78",
      "name": "Loop Over Items3"
    },
    {
      "parameters": {
        "amount": 1
      },
      "type": "n8n-nodes-base.wait",
      "typeVersion": 1.1,
      "position": [
        5168,
        496
      ],
      "id": "4bf6cead-0f48-49d8-b922-1b0836cef13c",
      "name": "Wait2",
      "webhookId": "e25b2674-0351-405a-9ef6-f306769b40c5"
    },
    {
      "parameters": {
        "jsCode": "const items = $input.all();\nconst output = [];\nconst columnMasterMap = {}; \n\nfor (const item of items) {\n  const input = item.json;\n  let rows = input.data || []; // Aquí viene el array 'data' de tu salida anterior\n  \n  for (const row of rows) {\n    const rowForOutput = {};\n    for (const key of Object.keys(row)) {\n      // Normalizamos la columna para el mapeo visual\n      const normalizedRef = key.toLowerCase().trim();\n      if (!columnMasterMap[normalizedRef]) {\n        columnMasterMap[normalizedRef] = key;\n      }\n      const officialHeader = columnMasterMap[normalizedRef];\n      rowForOutput[officialHeader] = row[key];\n    }\n    output.push({ json: rowForOutput });\n  }\n}\nreturn output;"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        4832,
        288
      ],
      "id": "f0461984-b8af-4a5c-a377-836a3d2f9f13",
      "name": "Code in JavaScript28"
    },
    {
      "parameters": {
        "operation": "toText",
        "sourceProperty": "data",
        "options": {
          "encoding": "utf8",
          "fileName": "={{$json.fileName}}"
        }
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        5264,
        784
      ],
      "id": "cafe133b-3d59-4be4-97ad-a7d3055a6768",
      "name": "Convert to File",
      "executeOnce": false
    },
    {
      "parameters": {
        "fieldToSplitOut": "rows",
        "include": "selectedOtherFields",
        "fieldsToInclude": "client",
        "options": {}
      },
      "type": "n8n-nodes-base.splitOut",
      "typeVersion": 1,
      "position": [
        5040,
        784
      ],
      "id": "0b90a3f8-34a6-44f1-a1af-a11d4105d165",
      "name": "Split Out5"
    },
    {
      "parameters": {
        "jsCode": "const items = $input.all();\nconst groups = {};\n\nfor (const item of items) {\n  const client = item.json.client || 'sin_nombre';\n  if (!groups[client]) groups[client] = [];\n  \n  const rowData = { ...item.json };\n  delete rowData.client;\n  groups[client].push(rowData);\n}\n\nreturn Object.keys(groups).map(clientName => {\n  return {\n    json: {\n      client: clientName,\n      rows: groups[clientName]\n    }\n  };\n});"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        4816,
        784
      ],
      "id": "bd78df07-618d-4ec3-8c25-3d5dbf7ea152",
      "name": "Code in JavaScript34"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.splitInBatches",
      "typeVersion": 3,
      "position": [
        4928,
        976
      ],
      "id": "26055cb8-3f27-443d-9e76-2b864474e671",
      "name": "Loop Over Items7"
    },
    {
      "parameters": {
        "amount": 1
      },
      "type": "n8n-nodes-base.wait",
      "typeVersion": 1.1,
      "position": [
        5376,
        976
      ],
      "id": "f08d487d-3e09-4255-a417-cdce2774e067",
      "name": "Wait3",
      "webhookId": "e25b2674-0351-405a-9ef6-f306769b40c5"
    },
    {
      "parameters": {
        "jsCode": "// Function node: \"Promote rows y quitar client (antes XLSX)\"\nconst items = $input.all();\n\nreturn items.map(item => {\n  // Nombre del campo que contiene la fila splitteada\n  const row = item.json.rows ?? item.json; // si ya estás en split, rows tiene la fila\n  // Promovemos los campos de row al root\n  const promoted = {};\n  if (row && typeof row === 'object') {\n    for (const k of Object.keys(row)) {\n      // si hay objetos anidados y quieres aplanarlos, puedes adaptar aquí\n      promoted[k] = row[k];\n    }\n  }\n\n  // BORRAR campo client (para que no salga como columna)\n  delete promoted.client;\n\n  // Devolver item que tendrá sólo los campos de la fila (sin client)\n  return { json: promoted };\n});\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        5152,
        976
      ],
      "id": "34c1231a-4de7-4382-9cd8-9e96f56b8b39",
      "name": "Code in JavaScript35"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst items = $input.all();\n\n// ---------------- HELPERS ----------------\nfunction norm(s) {\n  if (s === undefined || s === null) return \"\";\n  return String(s)\n    .toLowerCase()\n    .trim()\n    .normalize(\"NFD\")\n    .replace(/[\\u0300-\\u036f]/g, \"\");\n}\nfunction matchesAny(key, keywords) {\n  const nk = norm(key);\n  return keywords.some(kw => nk.includes(kw));\n}\nfunction findKey(obj, keywords) {\n  const keys = Object.keys(obj || {});\n  for (const k of keys) {\n    if (matchesAny(k, keywords)) return k;\n  }\n  return null;\n}\n\n// ---------------- KEYWORDS ----------------\nconst idKeys = ['identificacion','identificación','id','cedula','dni','nit','ruc'];\nconst nombresKeys = ['nombres','nombre','first_name','cliente','full_name','razon_social'];\nconst apellidosKeys = ['apellidos','apellido','last_name','surname'];\nconst emailKeys = ['email','correo','correo electronico','correo_electrónico','mail'];\nconst excludeKeys = ['ciudad','pais','direccion','barrio','city','country','address','neighborhood'];\n\n// ---------------- RECOLECTAR ROWS ----------------\nlet rows = [];\nif (items.length === 1 && Array.isArray(items[0].json?.data)) {\n  rows = items[0].json.data || [];\n} else {\n  rows = items.map(it => it.json || {});\n}\n\nconst output = [];\n\n// ================= PROCESO =================\nfor (const origRow of rows) {\n  const originalKeys = Object.keys(origRow);\n\n  // Detectar claves\n  const idKey = findKey(origRow, idKeys);\n  const nombresKey = findKey(origRow, nombresKeys);\n  const apellidosKey = findKey(origRow, apellidosKeys);\n  const emailKey = findKey(origRow, emailKeys);\n\n  // Valores\n  const idVal = idKey ? origRow[idKey] : \"\";\n  const nombresVal = nombresKey ? origRow[nombresKey] : \"\";\n  const apellidosVal = apellidosKey ? origRow[apellidosKey] : \"\";\n  const nombreCliente = `${nombresVal} ${apellidosVal}`.replace(/\\s+/g, \" \").trim();\n\n  // -------- DATOS NO UTILIZADOS --------\n  const datosNoUtilizados = {};\n  for (const k of originalKeys) {\n    if (excludeKeys.some(x => norm(k).includes(x))) {\n      const v = origRow[k];\n      if (v !== undefined && v !== null && String(v).trim() !== \"\") {\n        datosNoUtilizados[k] = v;\n      }\n    }\n  }\n\n  // -------- CONSTRUIR FILA RESPETANDO ORDEN --------\n  const exportRow = {};\n  let addedCedula = false;\n  let addedNombre = false;\n\n  for (const k of originalKeys) {\n    const nk = norm(k);\n\n    // EXCLUIDOS (NO SE INSERTAN AQUÍ)\n    if (excludeKeys.some(x => nk.includes(x))) continue;\n\n    // NOMBRES → Nombre del cliente\n    if (k === nombresKey) {\n      exportRow['Nombre del cliente'] = nombreCliente;\n      addedNombre = true;\n      continue;\n    }\n\n    // APELLIDOS → omitidos\n    if (k === apellidosKey) continue;\n\n    // IDENTIFICACIÓN → Cédula\n    if (k === idKey) {\n      exportRow['Cédula'] = idVal;\n      addedCedula = true;\n      continue;\n    }\n\n    // RESTO DE CAMPOS\n    exportRow[k] = origRow[k];\n  }\n\n  // Asegurar Cédula al inicio si no existía\n  if (!addedCedula) {\n    const tmp = { 'Cédula': idVal };\n    Object.assign(tmp, exportRow);\n    Object.keys(exportRow).forEach(k => delete exportRow[k]);\n    Object.assign(exportRow, tmp);\n  }\n\n  // Asegurar Nombre del cliente después de Cédula\n  if (!addedNombre && nombreCliente) {\n    const tmp = {};\n    let placed = false;\n    for (const k of Object.keys(exportRow)) {\n      tmp[k] = exportRow[k];\n      if (!placed && k === 'Cédula') {\n        tmp['Nombre del cliente'] = nombreCliente;\n        placed = true;\n      }\n    }\n    if (!placed) tmp['Nombre del cliente'] = nombreCliente;\n    Object.keys(exportRow).forEach(k => delete exportRow[k]);\n    Object.assign(exportRow, tmp);\n  }\n\n  // -------- DATOS NO UTILIZADOS SIEMPRE AL FINAL --------\n  if (Object.keys(datosNoUtilizados).length > 0) {\n    exportRow['Datos no utilizados'] = JSON.stringify(datosNoUtilizados);\n  }\n\n  // -------- ITEM PRINCIPAL --------\n  const mainItem = { json: exportRow };\n  Object.defineProperty(mainItem.json, '_dataset', {\n    value: 'principal',\n    enumerable: false\n  });\n  output.push(mainItem);\n\n  // -------- ITEM CÉDULA + EMAIL --------\n  const emailVal =\n    emailKey && origRow[emailKey] !== undefined\n      ? origRow[emailKey]\n      : origRow.email || origRow.correo || \"\";\n\n  const idEmailItem = {\n    json: {\n      'Cédula': exportRow['Cédula'] || \"\",\n      'email': emailVal || \"\"\n    }\n  };\n\n  Object.defineProperty(idEmailItem.json, '_dataset', {\n    value: 'id_email',\n    enumerable: false\n  });\n\n  output.push(idEmailItem);\n}\n\n// ================= SALIDA =================\nreturn output;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        5712,
        -464
      ],
      "id": "9414f83b-2fed-4720-a4f1-6969d6c6d566",
      "name": "Code in JavaScript40"
    },
    {
      "parameters": {
        "operation": "xlsx",
        "options": {
          "fileName": "general"
        }
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6160,
        -544
      ],
      "id": "82336f67-c2da-4295-824b-30d3af459407",
      "name": "Convert to File1"
    },
    {
      "parameters": {
        "operation": "xlsx",
        "options": {}
      },
      "type": "n8n-nodes-base.extractFromFile",
      "typeVersion": 1.1,
      "position": [
        5472,
        -464
      ],
      "id": "1a658512-2f44-458f-8a01-9816ee2f950b",
      "name": "Extract from File"
    },
    {
      "parameters": {
        "operation": "xlsx",
        "options": {
          "compression": false,
          "fileName": "email"
        }
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6160,
        -384
      ],
      "id": "d949c840-f252-4ee3-9d4f-87d63fe99e2c",
      "name": "Convert to File2"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst items = $input.all();\n\n// ---------------- HELPERS ----------------\nfunction norm(s) {\n  if (s === undefined || s === null) return \"\";\n  return String(s)\n    .toLowerCase()\n    .trim()\n    .normalize(\"NFD\")\n    .replace(/[\\u0300-\\u036f]/g, \"\");\n}\nfunction matchesAny(key, keywords) {\n  const nk = norm(key);\n  return keywords.some(kw => nk.includes(kw));\n}\nfunction findKey(obj, keywords) {\n  const keys = Object.keys(obj || {});\n  for (const k of keys) {\n    if (matchesAny(k, keywords)) return k;\n  }\n  return null;\n}\n\n// ---------------- KEYWORDS ----------------\nconst idKeys = ['identificacion','identificación','id','cedula','dni','nit','ruc'];\nconst nombresKeys = ['nombres','nombre','first_name','cliente','full_name','razon_social'];\nconst apellidosKeys = ['apellidos','apellido','last_name','surname'];\nconst emailKeys = ['email','correo','correo electronico','correo_electrónico','mail'];\nconst excludeKeys = ['ciudad','pais','direccion','barrio','city','country','address','neighborhood'];\n\n// ---------------- RECOLECTAR ROWS ----------------\nlet rows = [];\nif (items.length === 1 && Array.isArray(items[0].json?.data)) {\n  rows = items[0].json.data || [];\n} else {\n  rows = items.map(it => it.json || {});\n}\n\nconst output = [];\n\n// ================= PROCESO =================\nfor (const origRow of rows) {\n  const originalKeys = Object.keys(origRow);\n\n  // Detectar claves\n  const idKey = findKey(origRow, idKeys);\n  const nombresKey = findKey(origRow, nombresKeys);\n  const apellidosKey = findKey(origRow, apellidosKeys);\n  const emailKey = findKey(origRow, emailKeys);\n\n  // Valores\n  const idVal = idKey ? origRow[idKey] : \"\";\n  const nombresVal = nombresKey ? origRow[nombresKey] : \"\";\n  const apellidosVal = apellidosKey ? origRow[apellidosKey] : \"\";\n  const nombreCliente = `${nombresVal} ${apellidosVal}`.replace(/\\s+/g, \" \").trim();\n\n  // -------- DATOS NO UTILIZADOS --------\n  const datosNoUtilizados = {};\n  for (const k of originalKeys) {\n    if (excludeKeys.some(x => norm(k).includes(x))) {\n      const v = origRow[k];\n      if (v !== undefined && v !== null && String(v).trim() !== \"\") {\n        datosNoUtilizados[k] = v;\n      }\n    }\n  }\n\n  // -------- CONSTRUIR FILA RESPETANDO ORDEN --------\n  const exportRow = {};\n  let addedCedula = false;\n  let addedNombre = false;\n\n  for (const k of originalKeys) {\n    const nk = norm(k);\n\n    // EXCLUIDOS (NO SE INSERTAN AQUÍ)\n    if (excludeKeys.some(x => nk.includes(x))) continue;\n\n    // NOMBRES → Nombre del cliente\n    if (k === nombresKey) {\n      exportRow['Nombre del cliente'] = nombreCliente;\n      addedNombre = true;\n      continue;\n    }\n\n    // APELLIDOS → omitidos\n    if (k === apellidosKey) continue;\n\n    // IDENTIFICACIÓN → Cédula\n    if (k === idKey) {\n      exportRow['Cédula'] = idVal;\n      addedCedula = true;\n      continue;\n    }\n\n    // RESTO DE CAMPOS\n    exportRow[k] = origRow[k];\n  }\n\n  // Asegurar Cédula al inicio si no existía\n  if (!addedCedula) {\n    const tmp = { 'Cédula': idVal };\n    Object.assign(tmp, exportRow);\n    Object.keys(exportRow).forEach(k => delete exportRow[k]);\n    Object.assign(exportRow, tmp);\n  }\n\n  // Asegurar Nombre del cliente después de Cédula\n  if (!addedNombre && nombreCliente) {\n    const tmp = {};\n    let placed = false;\n    for (const k of Object.keys(exportRow)) {\n      tmp[k] = exportRow[k];\n      if (!placed && k === 'Cédula') {\n        tmp['Nombre del cliente'] = nombreCliente;\n        placed = true;\n      }\n    }\n    if (!placed) tmp['Nombre del cliente'] = nombreCliente;\n    Object.keys(exportRow).forEach(k => delete exportRow[k]);\n    Object.assign(exportRow, tmp);\n  }\n\n  // -------- DATOS NO UTILIZADOS SIEMPRE AL FINAL --------\n  if (Object.keys(datosNoUtilizados).length > 0) {\n    exportRow['Datos no utilizados'] = JSON.stringify(datosNoUtilizados);\n  }\n\n  // -------- ITEM PRINCIPAL --------\n  const mainItem = { json: exportRow };\n  Object.defineProperty(mainItem.json, '_dataset', {\n    value: 'principal',\n    enumerable: false\n  });\n  output.push(mainItem);\n\n  // -------- ITEM CÉDULA + EMAIL --------\n  const emailVal =\n    emailKey && origRow[emailKey] !== undefined\n      ? origRow[emailKey]\n      : origRow.email || origRow.correo || \"\";\n\n  const idEmailItem = {\n    json: {\n      'Cédula': exportRow['Cédula'] || \"\",\n      'email': emailVal || \"\"\n    }\n  };\n\n  Object.defineProperty(idEmailItem.json, '_dataset', {\n    value: 'id_email',\n    enumerable: false\n  });\n\n  output.push(idEmailItem);\n}\n\n// ================= SALIDA =================\nreturn output;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        5552,
        0
      ],
      "id": "6918968d-8fa0-4dbf-ab24-f3886c02365f",
      "name": "Code in JavaScript42"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.extractFromFile",
      "typeVersion": 1.1,
      "position": [
        5376,
        0
      ],
      "id": "6d544ec1-bbe3-47e9-b3e2-0f2a01948612",
      "name": "Extract from File1"
    },
    {
      "parameters": {
        "jsCode": "// Function node: eliminar campos internos antes de salida\nfor (let i = 0; i < items.length; i++) {\n  if (items[i].json) {\n    delete items[i].json._dataset;\n    delete items[i].json._fileName;\n  }\n}\nreturn items;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        6528,
        -576
      ],
      "id": "70fd0f95-664f-4b69-82ce-8f1875a407a8",
      "name": "Code in JavaScript15"
    },
    {
      "parameters": {
        "jsCode": "// Function node: eliminar campos internos antes de salida\nfor (let i = 0; i < items.length; i++) {\n  if (items[i].json) {\n    delete items[i].json._dataset;\n    delete items[i].json._fileName;\n  }\n}\nreturn items;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        6528,
        -432
      ],
      "id": "2f7e81cf-32e4-4c5b-9392-b6b220e98759",
      "name": "Code in JavaScript17"
    },
    {
      "parameters": {
        "jsCode": "// Function node: eliminar campos internos antes de salida\nfor (let i = 0; i < items.length; i++) {\n  if (items[i].json) {\n    delete items[i].json._dataset;\n    delete items[i].json._fileName;\n  }\n}\nreturn items;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        6528,
        -288
      ],
      "id": "89f6914b-ac6d-4d80-8166-c3204e7155c0",
      "name": "Code in JavaScript21"
    },
    {
      "parameters": {
        "jsCode": "// Function node: eliminar campos internos antes de salida\nfor (let i = 0; i < items.length; i++) {\n  if (items[i].json) {\n    delete items[i].json._dataset;\n    delete items[i].json._fileName;\n  }\n}\nreturn items;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        6528,
        -144
      ],
      "id": "6979ac62-5f64-4810-88d4-b7ac198e6c07",
      "name": "Code in JavaScript23"
    },
    {
      "parameters": {
        "jsCode": "// Function node: eliminar campos internos antes de salida\nfor (let i = 0; i < items.length; i++) {\n  if (items[i].json) {\n    delete items[i].json._dataset;\n    delete items[i].json._fileName;\n  }\n}\nreturn items;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        6528,
        432
      ],
      "id": "c3e15e42-1375-443b-81f6-948bd1c89767",
      "name": "Code in JavaScript24"
    },
    {
      "parameters": {
        "jsCode": "// Function node: eliminar campos internos antes de salida\nfor (let i = 0; i < items.length; i++) {\n  if (items[i].json) {\n    delete items[i].json._dataset;\n    delete items[i].json._fileName;\n  }\n}\nreturn items;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        6528,
        144
      ],
      "id": "2962aa8c-8444-4e1f-b6ad-2607cda279a3",
      "name": "Code in JavaScript26"
    },
    {
      "parameters": {
        "jsCode": "// Function node: eliminar campos internos antes de salida\nfor (let i = 0; i < items.length; i++) {\n  if (items[i].json) {\n    delete items[i].json._dataset;\n    delete items[i].json._fileName;\n  }\n}\nreturn items;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        6528,
        0
      ],
      "id": "766d5418-d2ad-4bed-835d-7b5c82081352",
      "name": "Code in JavaScript27"
    },
    {
      "parameters": {
        "jsCode": "// Function node: eliminar campos internos antes de salida\nfor (let i = 0; i < items.length; i++) {\n  if (items[i].json) {\n    delete items[i].json._dataset;\n    delete items[i].json._fileName;\n  }\n}\nreturn items;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        6528,
        288
      ],
      "id": "518633f6-dd2d-4eac-a9b8-450b3923e8a3",
      "name": "Code in JavaScript36"
    },
    {
      "parameters": {
        "jsCode": "// Function node: eliminar campos internos antes de salida\nfor (let i = 0; i < items.length; i++) {\n  if (items[i].json) {\n    delete items[i].json._dataset;\n    delete items[i].json._fileName;\n  }\n}\nreturn items;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        6528,
        576
      ],
      "id": "6c379955-aff6-4298-b657-8c2c617ba561",
      "name": "Code in JavaScript37"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6800,
        0
      ],
      "name": "Convert to File12",
      "id": "8b2afd28-167d-4fdc-be97-a41bbc7a5c2d"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6800,
        -288
      ],
      "name": "Convert to File13",
      "id": "726ad65e-c77f-43b4-90bf-46dc5a16a2f5"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6800,
        -144
      ],
      "name": "Convert to File14",
      "id": "3a33d8a3-166f-4797-8dee-ff07cdd93f29"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6800,
        144
      ],
      "name": "Convert to File15",
      "id": "4c126f5c-12f3-400a-ba28-f83decab366c"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6800,
        288
      ],
      "name": "Convert to File16",
      "id": "655c63bf-f5a0-4e52-b890-c7fb90975012"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6800,
        576
      ],
      "name": "Convert to File17",
      "id": "80e89be9-a9a0-4009-9281-3fca8c166271"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6800,
        432
      ],
      "name": "Convert to File18",
      "id": "a8e92257-20f5-4bc4-8c61-549d10852103"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6800,
        -432
      ],
      "name": "Convert to File19",
      "id": "07de47b7-db6a-48c1-b7e8-c00f9c3ca46c"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6800,
        -576
      ],
      "name": "Convert to File20",
      "id": "e7c17880-5db1-4efa-b3eb-bb177384decb"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{ $json._fileName }}",
                    "rightValue": "Archivo 1",
                    "operator": {
                      "type": "string",
                      "operation": "equals"
                    },
                    "id": "9d32dd96-c782-4ae4-bd73-f02114a51c1a"
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "a4672182-54fc-41a6-b028-dd1232028128",
                    "leftValue": "={{ $json._fileName }}",
                    "rightValue": "Archivo 2",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "cbff4d35-0d27-4e22-99fc-7455d93b19c1",
                    "leftValue": "={{ $json._fileName }}",
                    "rightValue": "Archivo 3",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "a2545c24-cd24-4131-bd85-0ba0407cf28d",
                    "leftValue": "={{ $json._fileName }}",
                    "rightValue": "Archivo 4",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "05b22779-204d-4867-a26f-8472cc0ada53",
                    "leftValue": "={{ $json._fileName }}",
                    "rightValue": "Archivo 5",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "ee34a498-f60f-4b90-9bb2-7599f9611b68",
                    "leftValue": "={{ $json._fileName }}",
                    "rightValue": "Archivo 6",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "6275b76c-c657-4c15-bcd9-9d4ffe64a38e",
                    "leftValue": "={{ $json._fileName }}",
                    "rightValue": "Archivo 7",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "8e82b1aa-2644-4e1a-8ea5-9669da0cc5c0",
                    "leftValue": "={{ $json._fileName }}",
                    "rightValue": "Archivo 8",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "de3f9df4-0569-4418-92a2-71ec9dcaef9b",
                    "leftValue": "={{ $json._fileName }}",
                    "rightValue": "Archivo 9",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        6208,
        -112
      ],
      "name": "Switch19",
      "id": "f606348c-962d-48c1-892d-c10833d8beee"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst items = $input.all();\n\n// ---------------- HELPERS ----------------\nfunction norm(s) {\n  if (s === undefined || s === null) return \"\";\n  return String(s)\n    .toLowerCase()\n    .trim()\n    .normalize(\"NFD\")\n    .replace(/[\\u0300-\\u036f]/g, \"\");\n}\nfunction matchesAny(key, keywords) {\n  const nk = norm(key);\n  return keywords.some(kw => nk.includes(kw));\n}\nfunction findKey(obj, keywords) {\n  const keys = Object.keys(obj || {});\n  for (const k of keys) {\n    if (matchesAny(k, keywords)) return k;\n  }\n  return null;\n}\n\n// ---------------- KEYWORDS ----------------\nconst idKeys = ['identificacion','identificación','id','cedula','dni','nit','ruc'];\nconst nombresKeys = ['nombres','nombre','first_name','cliente','full_name','razon_social'];\nconst apellidosKeys = ['apellidos','apellido','last_name','surname'];\nconst emailKeys = ['email','correo','correo electronico','correo_electrónico','mail'];\nconst excludeKeys = ['ciudad','pais','direccion','barrio','city','country','address','neighborhood'];\n\n// ---------------- RECOLECTAR ROWS ----------------\nlet rows = [];\nif (items.length === 1 && Array.isArray(items[0].json?.data)) {\n  rows = items[0].json.data || [];\n} else {\n  rows = items.map(it => it.json || {});\n}\n\nconst output = [];\n\n// ================= PROCESO =================\nfor (const origRow of rows) {\n  const originalKeys = Object.keys(origRow);\n\n  // Detectar claves\n  const idKey = findKey(origRow, idKeys);\n  const nombresKey = findKey(origRow, nombresKeys);\n  const apellidosKey = findKey(origRow, apellidosKeys);\n  const emailKey = findKey(origRow, emailKeys);\n\n  // Valores\n  const idVal = idKey ? origRow[idKey] : \"\";\n  const nombresVal = nombresKey ? origRow[nombresKey] : \"\";\n  const apellidosVal = apellidosKey ? origRow[apellidosKey] : \"\";\n  const nombreCliente = `${nombresVal} ${apellidosVal}`.replace(/\\s+/g, \" \").trim();\n\n  // -------- DATOS NO UTILIZADOS --------\n  const datosNoUtilizados = {};\n  for (const k of originalKeys) {\n    if (excludeKeys.some(x => norm(k).includes(x))) {\n      const v = origRow[k];\n      if (v !== undefined && v !== null && String(v).trim() !== \"\") {\n        datosNoUtilizados[k] = v;\n      }\n    }\n  }\n\n  // -------- CONSTRUIR FILA RESPETANDO ORDEN --------\n  const exportRow = {};\n  let addedCedula = false;\n  let addedNombre = false;\n\n  for (const k of originalKeys) {\n    const nk = norm(k);\n\n    // EXCLUIDOS (NO SE INSERTAN AQUÍ)\n    if (excludeKeys.some(x => nk.includes(x))) continue;\n\n    // NOMBRES → Nombre del cliente\n    if (k === nombresKey) {\n      exportRow['Nombre del cliente'] = nombreCliente;\n      addedNombre = true;\n      continue;\n    }\n\n    // APELLIDOS → omitidos\n    if (k === apellidosKey) continue;\n\n    // IDENTIFICACIÓN → Cédula\n    if (k === idKey) {\n      exportRow['Cédula'] = idVal;\n      addedCedula = true;\n      continue;\n    }\n\n    // RESTO DE CAMPOS\n    exportRow[k] = origRow[k];\n  }\n\n  // Asegurar Cédula al inicio si no existía\n  if (!addedCedula) {\n    const tmp = { 'Cédula': idVal };\n    Object.assign(tmp, exportRow);\n    Object.keys(exportRow).forEach(k => delete exportRow[k]);\n    Object.assign(exportRow, tmp);\n  }\n\n  // Asegurar Nombre del cliente después de Cédula\n  if (!addedNombre && nombreCliente) {\n    const tmp = {};\n    let placed = false;\n    for (const k of Object.keys(exportRow)) {\n      tmp[k] = exportRow[k];\n      if (!placed && k === 'Cédula') {\n        tmp['Nombre del cliente'] = nombreCliente;\n        placed = true;\n      }\n    }\n    if (!placed) tmp['Nombre del cliente'] = nombreCliente;\n    Object.keys(exportRow).forEach(k => delete exportRow[k]);\n    Object.assign(exportRow, tmp);\n  }\n\n  // -------- DATOS NO UTILIZADOS SIEMPRE AL FINAL --------\n  if (Object.keys(datosNoUtilizados).length > 0) {\n    exportRow['Datos no utilizados'] = JSON.stringify(datosNoUtilizados);\n  }\n\n  // -------- ITEM PRINCIPAL --------\n  const mainItem = { json: exportRow };\n  Object.defineProperty(mainItem.json, '_dataset', {\n    value: 'principal',\n    enumerable: false\n  });\n  output.push(mainItem);\n\n  // -------- ITEM CÉDULA + EMAIL --------\n  const emailVal =\n    emailKey && origRow[emailKey] !== undefined\n      ? origRow[emailKey]\n      : origRow.email || origRow.correo || \"\";\n\n  const idEmailItem = {\n    json: {\n      'Cédula': exportRow['Cédula'] || \"\",\n      'email': emailVal || \"\"\n    }\n  };\n\n  Object.defineProperty(idEmailItem.json, '_dataset', {\n    value: 'id_email',\n    enumerable: false\n  });\n\n  output.push(idEmailItem);\n}\n\n// ================= SALIDA =================\nreturn output;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        5552,
        464
      ],
      "id": "68470042-dec1-4e2b-883f-a0f3947a2906",
      "name": "Code in JavaScript43"
    },
    {
      "parameters": {
        "operation": "fromJson",
        "options": {}
      },
      "type": "n8n-nodes-base.extractFromFile",
      "typeVersion": 1.1,
      "position": [
        5376,
        464
      ],
      "id": "e3a91c1c-b577-45fb-ad84-44243a929082",
      "name": "Extract from File2"
    },
    {
      "parameters": {
        "operation": "toJson",
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        5904,
        544
      ],
      "id": "cbf9ed37-e11c-4b11-b017-98a0a485946d",
      "name": "Convert to File8"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{$json._dataset}}",
                    "rightValue": "principal",
                    "operator": {
                      "type": "string",
                      "operation": "equals"
                    },
                    "id": "9d32dd96-c782-4ae4-bd73-f02114a51c1a"
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "a4672182-54fc-41a6-b028-dd1232028128",
                    "leftValue": "={{$json._dataset}}",
                    "rightValue": "id_email",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        5712,
        464
      ],
      "id": "a44d378e-3337-4f52-a0c5-9d7e0bfe0d4b",
      "name": "Switch17"
    },
    {
      "parameters": {
        "operation": "toJson",
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        5904,
        400
      ],
      "id": "27aa973d-c6b9-4f68-b8ea-1aaf9f94b207",
      "name": "Convert to File9"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst items = $input.all();\n\n// ---------------- HELPERS ----------------\nfunction norm(s) {\n  if (s === undefined || s === null) return \"\";\n  return String(s)\n    .toLowerCase()\n    .trim()\n    .normalize(\"NFD\")\n    .replace(/[\\u0300-\\u036f]/g, \"\");\n}\nfunction matchesAny(key, keywords) {\n  const nk = norm(key);\n  return keywords.some(kw => nk.includes(kw));\n}\nfunction findKey(obj, keywords) {\n  const keys = Object.keys(obj || {});\n  for (const k of keys) {\n    if (matchesAny(k, keywords)) return k;\n  }\n  return null;\n}\n\n// ---------------- KEYWORDS ----------------\nconst idKeys = ['identificacion','identificación','id','cedula','dni','nit','ruc'];\nconst nombresKeys = ['nombres','nombre','first_name','cliente','full_name','razon_social'];\nconst apellidosKeys = ['apellidos','apellido','last_name','surname'];\nconst emailKeys = ['email','correo','correo electronico','correo_electrónico','mail'];\nconst excludeKeys = ['ciudad','pais','direccion','barrio','city','country','address','neighborhood'];\n\n// ---------------- RECOLECTAR ROWS ----------------\nlet rows = [];\nif (items.length === 1 && Array.isArray(items[0].json?.data)) {\n  rows = items[0].json.data || [];\n} else {\n  rows = items.map(it => it.json || {});\n}\n\nconst output = [];\n\n// ================= PROCESO =================\nfor (const origRow of rows) {\n  const originalKeys = Object.keys(origRow);\n\n  // Detectar claves\n  const idKey = findKey(origRow, idKeys);\n  const nombresKey = findKey(origRow, nombresKeys);\n  const apellidosKey = findKey(origRow, apellidosKeys);\n  const emailKey = findKey(origRow, emailKeys);\n\n  // Valores\n  const idVal = idKey ? origRow[idKey] : \"\";\n  const nombresVal = nombresKey ? origRow[nombresKey] : \"\";\n  const apellidosVal = apellidosKey ? origRow[apellidosKey] : \"\";\n  const nombreCliente = `${nombresVal} ${apellidosVal}`.replace(/\\s+/g, \" \").trim();\n\n  // -------- DATOS NO UTILIZADOS --------\n  const datosNoUtilizados = {};\n  for (const k of originalKeys) {\n    if (excludeKeys.some(x => norm(k).includes(x))) {\n      const v = origRow[k];\n      if (v !== undefined && v !== null && String(v).trim() !== \"\") {\n        datosNoUtilizados[k] = v;\n      }\n    }\n  }\n\n  // -------- CONSTRUIR FILA RESPETANDO ORDEN --------\n  const exportRow = {};\n  let addedCedula = false;\n  let addedNombre = false;\n\n  for (const k of originalKeys) {\n    const nk = norm(k);\n\n    // EXCLUIDOS (NO SE INSERTAN AQUÍ)\n    if (excludeKeys.some(x => nk.includes(x))) continue;\n\n    // NOMBRES → Nombre del cliente\n    if (k === nombresKey) {\n      exportRow['Nombre del cliente'] = nombreCliente;\n      addedNombre = true;\n      continue;\n    }\n\n    // APELLIDOS → omitidos\n    if (k === apellidosKey) continue;\n\n    // IDENTIFICACIÓN → Cédula\n    if (k === idKey) {\n      exportRow['Cédula'] = idVal;\n      addedCedula = true;\n      continue;\n    }\n\n    // RESTO DE CAMPOS\n    exportRow[k] = origRow[k];\n  }\n\n  // Asegurar Cédula al inicio si no existía\n  if (!addedCedula) {\n    const tmp = { 'Cédula': idVal };\n    Object.assign(tmp, exportRow);\n    Object.keys(exportRow).forEach(k => delete exportRow[k]);\n    Object.assign(exportRow, tmp);\n  }\n\n  // Asegurar Nombre del cliente después de Cédula\n  if (!addedNombre && nombreCliente) {\n    const tmp = {};\n    let placed = false;\n    for (const k of Object.keys(exportRow)) {\n      tmp[k] = exportRow[k];\n      if (!placed && k === 'Cédula') {\n        tmp['Nombre del cliente'] = nombreCliente;\n        placed = true;\n      }\n    }\n    if (!placed) tmp['Nombre del cliente'] = nombreCliente;\n    Object.keys(exportRow).forEach(k => delete exportRow[k]);\n    Object.assign(exportRow, tmp);\n  }\n\n  // -------- DATOS NO UTILIZADOS SIEMPRE AL FINAL --------\n  if (Object.keys(datosNoUtilizados).length > 0) {\n    exportRow['Datos no utilizados'] = JSON.stringify(datosNoUtilizados);\n  }\n\n  // -------- ITEM PRINCIPAL --------\n  const mainItem = { json: exportRow };\n  Object.defineProperty(mainItem.json, '_dataset', {\n    value: 'principal',\n    enumerable: false\n  });\n  output.push(mainItem);\n\n  // -------- ITEM CÉDULA + EMAIL --------\n  const emailVal =\n    emailKey && origRow[emailKey] !== undefined\n      ? origRow[emailKey]\n      : origRow.email || origRow.correo || \"\";\n\n  const idEmailItem = {\n    json: {\n      'Cédula': exportRow['Cédula'] || \"\",\n      'email': emailVal || \"\"\n    }\n  };\n\n  Object.defineProperty(idEmailItem.json, '_dataset', {\n    value: 'id_email',\n    enumerable: false\n  });\n\n  output.push(idEmailItem);\n}\n\n// ================= SALIDA =================\nreturn output;\n"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        5744,
        960
      ],
      "id": "e7d22974-2a37-44f1-8bc7-b8a0731a4c8c",
      "name": "Code in JavaScript44"
    },
    {
      "parameters": {
        "operation": "text",
        "options": {}
      },
      "type": "n8n-nodes-base.extractFromFile",
      "typeVersion": 1.1,
      "position": [
        5568,
        960
      ],
      "id": "be4ef404-4aea-45ac-b5cb-dbc932f5c870",
      "name": "Extract from File5"
    },
    {
      "parameters": {
        "operation": "toText",
        "sourceProperty": "data",
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6096,
        1040
      ],
      "id": "a6fb75e2-87b2-487c-9e9d-49bda33ed7f6",
      "name": "Convert to File10"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{$json._dataset}}",
                    "rightValue": "principal",
                    "operator": {
                      "type": "string",
                      "operation": "equals"
                    },
                    "id": "9d32dd96-c782-4ae4-bd73-f02114a51c1a"
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "a4672182-54fc-41a6-b028-dd1232028128",
                    "leftValue": "={{$json._dataset}}",
                    "rightValue": "id_email",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        5904,
        960
      ],
      "id": "69843133-572a-4c3e-ae2f-617e7d737f13",
      "name": "Switch18"
    },
    {
      "parameters": {
        "operation": "toText",
        "sourceProperty": "data",
        "options": {}
      },
      "type": "n8n-nodes-base.convertToFile",
      "typeVersion": 1.1,
      "position": [
        6096,
        896
      ],
      "id": "605c9da4-dfe1-47f9-8067-fab20d29e41e",
      "name": "Convert to File11"
    },
    {
      "parameters": {
        "options": {}
      },
      "type": "n8n-nodes-base.splitInBatches",
      "typeVersion": 3,
      "position": [
        5264,
        -480
      ],
      "id": "7c224a1e-2c81-4ad0-b460-324adde3fb66",
      "name": "Loop Over Items8"
    },
    {
      "parameters": {
        "rules": {
          "values": [
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "leftValue": "={{$json._dataset}}",
                    "rightValue": "principal",
                    "operator": {
                      "type": "string",
                      "operation": "equals"
                    },
                    "id": "9d32dd96-c782-4ae4-bd73-f02114a51c1a"
                  }
                ],
                "combinator": "and"
              }
            },
            {
              "conditions": {
                "options": {
                  "caseSensitive": true,
                  "leftValue": "",
                  "typeValidation": "strict",
                  "version": 3
                },
                "conditions": [
                  {
                    "id": "a4672182-54fc-41a6-b028-dd1232028128",
                    "leftValue": "={{$json._dataset}}",
                    "rightValue": "id_email",
                    "operator": {
                      "type": "string",
                      "operation": "equals",
                      "name": "filter.operator.equals"
                    }
                  }
                ],
                "combinator": "and"
              }
            }
          ]
        },
        "options": {}
      },
      "type": "n8n-nodes-base.switch",
      "typeVersion": 3.4,
      "position": [
        5952,
        -464
      ],
      "id": "b0fca83b-7187-46ff-9163-04d7892b0cd1",
      "name": "Switch15"
    },
    {
      "parameters": {
        "jsCode": "// Mode: Run Once for All Items\nconst items = $input.all();\nconst out = [];\n\nconst clientsMeta = {}; \nconst audit = {\n  totalRowsProcessed: 0,\n  clientsDetected: [],\n  filesByClient: {}\n};\n\nfor (const it of items) {\n  const payload = it.json || {};\n  if (payload.audit) continue;\n\n  const src = payload.source || {};\n  const client = src.clientFolder || \"Sin_Cliente\";\n  const fileName = src.fileName || \"unknown_file\";\n  const extractor = src.extractor || \"unknown\";\n  const rawData = payload.data;\n\n  if (!clientsMeta[client]) {\n    clientsMeta[client] = { files: new Set(), extractors: new Set(), totalRecords: 0, maxCols: 0 };\n    audit.clientsDetected.push(client);\n    audit.filesByClient[client] = [];\n  }\n\n  clientsMeta[client].files.add(fileName);\n  clientsMeta[client].extractors.add(extractor);\n  audit.filesByClient[client].push(fileName);\n\n  const rows = Array.isArray(rawData) ? rawData : [rawData];\n\n  for (const row of rows) {\n    if (!row || typeof row !== 'object') continue;\n\n    // 1. Calculamos el conteo de columnas original\n    const colCount = Object.keys(row).length;\n    clientsMeta[client].maxCols = Math.max(clientsMeta[client].maxCols, colCount);\n    clientsMeta[client].totalRecords++;\n    audit.totalRowsProcessed++;\n\n    // 2. CREAMOS EL OBJETO DE SALIDA\n    // Para que no se pisen entre archivos, el truco está en cómo\n    // enviamos el objeto. Al mantener 'fileName', n8n debería entender\n    // el origen, pero para FORZAR que se impriman columnas repetidas en Excel:\n    \n    out.push({\n      json: {\n        client,\n        fileName,\n        extractor,\n        data: row // ENCAPSULAMOS la data aquí para no perder la estructura cruda\n      }\n    });\n  }\n}\n\nconst recommendations = {};\nfor (const client in clientsMeta) {\n  const meta = clientsMeta[client];\n  const extractorsArr = Array.from(meta.extractors);\n  let recommendedExt = \"xlsx\"; \n  if (meta.totalRecords > 5000) recommendedExt = \"csv\";\n  else if (extractorsArr.includes(\"json\") && meta.maxCols < 3) recommendedExt = \"json\";\n  else if (meta.maxCols === 1 || (extractorsArr.includes(\"text_or_pdf\") && meta.totalRecords < 100)) recommendedExt = \"txt\";\n\n  recommendations[client] = {\n    filesProcessed: Array.from(meta.files),\n    extractorsUsed: extractorsArr,\n    totalRecords: meta.totalRecords,\n    maxColsDetected: meta.maxCols,\n    recommendedExtension: recommendedExt\n  };\n}\n\nreturn [{ json: { audit, recommendations } }, ...out];"
      },
      "type": "n8n-nodes-base.code",
      "typeVersion": 2,
      "position": [
        3536,
        32
      ],
      "id": "5a073821-1675-4c5e-93d9-f5420725838a",
      "name": "Code in JavaScript14"
    }
  ],
  connections: {
    "If": {
      "main": [
        [
          {
            "node": "Code in JavaScript45",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript45": {
      "main": [
        [
          {
            "node": "Switch20",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Switch20": {
      "main": [
        [
          {
            "node": "Is Email Source?",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Is Email Source?2",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Is Email Source?3",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Is Email Source?4",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Is Email Source?5",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Is Email Source?6",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Is Email Source?1",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Is Email Source?7",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Is Email Source?8",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Is Email Source?9",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Is Email Source?10",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Is Email Source?11",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Is Email Source?": {
      "main": [
        [
          {
            "node": "Code in JavaScript19",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Download file CSV",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Is Email Source?11": {
      "main": [
        [
          {
            "node": "Code in JavaScript33",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Download file NEEDS_CONVERSION",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Is Email Source?10": {
      "main": [
        [
          {
            "node": "Code in JavaScript32",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Download file BINARIO",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Is Email Source?9": {
      "main": [
        [
          {
            "node": "Loop Over Items6",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Download file XLSX",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Loop Over Items6": {
      "main": [
        [
          {
            "node": "Switch11",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Extract from File8",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript13": {
      "main": [
        [
          {
            "node": "Loop Over Items6",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Is Email Source?8": {
      "main": [
        [
          {
            "node": "Loop Over Items5",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Download file XLS",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Loop Over Items5": {
      "main": [
        [
          {
            "node": "Switch9",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Extract from File7",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Is Email Source?7": {
      "main": [
        [
          {
            "node": "Loop Over Items4",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Download file ODS",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Loop Over Items4": {
      "main": [
        [
          {
            "node": "Switch10",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Extract from File9",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Extract from File9": {
      "main": [
        [
          {
            "node": "Code in JavaScript11",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Is Email Source?1": {
      "main": [
        [
          {
            "node": "Code in JavaScript31",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Download file XML",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Is Email Source?6": {
      "main": [
        [
          {
            "node": "Code in JavaScript30",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Download file HTML",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Is Email Source?4": {
      "main": [
        [
          {
            "node": "Extract from File3",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Download file PDF",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Is Email Source?3": {
      "main": [
        [
          {
            "node": "Code in JavaScript29",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Download file TEXT FILE",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript19": {
      "main": [
        [
          {
            "node": "Code in JavaScript7",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Is Email Source?2": {
      "main": [
        [
          {
            "node": "Code in JavaScript18",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Download file JSON",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Switch8": {
      "main": [
        [
          {
            "node": "Merge1",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript31": {
      "main": [
        [
          {
            "node": "Code in JavaScript5",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript33": {
      "main": [
        [
          {
            "node": "Code in JavaScript6",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript32": {
      "main": [
        [
          {
            "node": "Code in JavaScript2",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Merge3": {
      "main": [
        [
          {
            "node": "Merge4",
            "type": "main",
            "index": 1
          }
        ]
      ]
    },
    "Switch12": {
      "main": [
        [
          {
            "node": "Merge3",
            "type": "main",
            "index": 4
          }
        ]
      ]
    },
    "Switch11": {
      "main": [
        [
          {
            "node": "Merge3",
            "type": "main",
            "index": 3
          }
        ]
      ]
    },
    "Switch9": {
      "main": [
        [
          {
            "node": "Merge3",
            "type": "main",
            "index": 2
          }
        ]
      ]
    },
    "Switch10": {
      "main": [
        [
          {
            "node": "Merge3",
            "type": "main",
            "index": 1
          }
        ]
      ]
    },
    "Code in JavaScript12": {
      "main": [
        [
          {
            "node": "Loop Over Items5",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript11": {
      "main": [
        [
          {
            "node": "Loop Over Items4",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript18": {
      "main": [
        [
          {
            "node": "Code in JavaScript8",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript29": {
      "main": [
        [
          {
            "node": "Code in JavaScript9",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Extract from File3": {
      "main": [
        [
          {
            "node": "Code in JavaScript10",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript10": {
      "main": [
        [
          {
            "node": "Switch5",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript9": {
      "main": [
        [
          {
            "node": "Switch6",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript8": {
      "main": [
        [
          {
            "node": "Switch7",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript7": {
      "main": [
        [
          {
            "node": "Switch8",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Switch4": {
      "main": [
        [
          {
            "node": "Merge3",
            "type": "main",
            "index": 5
          }
        ]
      ]
    },
    "Code in JavaScript6": {
      "main": [
        [
          {
            "node": "Switch4",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Download file NEEDS_CONVERSION": {
      "main": [
        [
          {
            "node": "Code in JavaScript33",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Download file BINARIO": {
      "main": [
        [
          {
            "node": "HTTP Request1",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Download file XLSX": {
      "main": [
        [
          {
            "node": "Loop Over Items6",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Download file XLS": {
      "main": [
        [
          {
            "node": "Loop Over Items5",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Download file ODS": {
      "main": [
        [
          {
            "node": "Loop Over Items4",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Switch3": {
      "main": [
        [
          {
            "node": "Merge3",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Download file XML": {
      "main": [
        [
          {
            "node": "Code in JavaScript31",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Download file HTML": {
      "main": [
        [
          {
            "node": "Code in JavaScript30",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Is Email Source?5": {
      "main": [
        [
          {
            "node": "Extract from File4",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Download file RTF",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Download file PDF": {
      "main": [
        [
          {
            "node": "Extract from File3",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Download file TEXT FILE": {
      "main": [
        [
          {
            "node": "Code in JavaScript29",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Download file JSON": {
      "main": [
        [
          {
            "node": "Code in JavaScript18",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Download file CSV": {
      "main": [
        [
          {
            "node": "Code in JavaScript19",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript5": {
      "main": [
        [
          {
            "node": "Switch3",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript30": {
      "main": [
        [
          {
            "node": "Code in JavaScript4",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript4": {
      "main": [
        [
          {
            "node": "Switch2",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Download file RTF": {
      "main": [
        [
          {
            "node": "Extract from File4",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript3": {
      "main": [
        [
          {
            "node": "Switch1",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "HTTP Request1": {
      "main": [
        [
          {
            "node": "Code in JavaScript32",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript2": {
      "main": [
        [
          {
            "node": "Switch12",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Extract from File8": {
      "main": [
        [
          {
            "node": "Code in JavaScript13",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Extract from File7": {
      "main": [
        [
          {
            "node": "Code in JavaScript12",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Extract from File4": {
      "main": [
        [
          {
            "node": "Code in JavaScript3",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Switch2": {
      "main": [
        [
          {
            "node": "Merge1",
            "type": "main",
            "index": 5
          }
        ]
      ]
    },
    "Switch7": {
      "main": [
        [
          {
            "node": "Merge1",
            "type": "main",
            "index": 1
          }
        ]
      ]
    },
    "Switch6": {
      "main": [
        [
          {
            "node": "Merge1",
            "type": "main",
            "index": 2
          }
        ]
      ]
    },
    "Switch5": {
      "main": [
        [
          {
            "node": "Merge1",
            "type": "main",
            "index": 3
          }
        ]
      ]
    },
    "Merge1": {
      "main": [
        [
          {
            "node": "Merge4",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Convert to File4": {
      "main": [
        [
          {
            "node": "Wait",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Filter": {
      "main": [
        [
          {
            "node": "Code in JavaScript16",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript16": {
      "main": [
        [
          {
            "node": "Switch13",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Switch13": {
      "main": [
        [
          {
            "node": "Loop Over Items1",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Loop Over Items2",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Loop Over Items3",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Code in JavaScript20",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript20": {
      "main": [
        [
          {
            "node": "Code in JavaScript34",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Loop Over Items1": {
      "main": [
        [
          {
            "node": "Loop Over Items8",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Code in JavaScript22",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Wait": {
      "main": [
        [
          {
            "node": "Loop Over Items1",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript22": {
      "main": [
        [
          {
            "node": "Convert to File4",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Convert to File5": {
      "main": [
        [
          {
            "node": "Wait1",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Loop Over Items2": {
      "main": [
        [
          {
            "node": "Extract from File1",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Code in JavaScript25",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Wait1": {
      "main": [
        [
          {
            "node": "Loop Over Items2",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript25": {
      "main": [
        [
          {
            "node": "Convert to File5",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Convert to File6": {
      "main": [
        [
          {
            "node": "Wait2",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Loop Over Items3": {
      "main": [
        [
          {
            "node": "Extract from File2",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Code in JavaScript28",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Wait2": {
      "main": [
        [
          {
            "node": "Loop Over Items3",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript28": {
      "main": [
        [
          {
            "node": "Convert to File6",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Convert to File": {
      "main": [
        [
          {
            "node": "Wait3",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Split Out5": {
      "main": [
        [
          {
            "node": "Code in JavaScript35",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript34": {
      "main": [
        [
          {
            "node": "Loop Over Items7",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Loop Over Items7": {
      "main": [
        [
          {
            "node": "Extract from File5",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Split Out5",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Wait3": {
      "main": [
        [
          {
            "node": "Loop Over Items7",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript35": {
      "main": [
        [
          {
            "node": "Convert to File",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript40": {
      "main": [
        [
          {
            "node": "Switch15",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Extract from File": {
      "main": [
        [
          {
            "node": "Code in JavaScript40",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript42": {
      "main": [
        [
          {
            "node": "Switch19",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Extract from File1": {
      "main": [
        [
          {
            "node": "Code in JavaScript42",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript15": {
      "main": [
        [
          {
            "node": "Convert to File20",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript17": {
      "main": [
        [
          {
            "node": "Convert to File19",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript21": {
      "main": [
        [
          {
            "node": "Convert to File13",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript23": {
      "main": [
        [
          {
            "node": "Convert to File14",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript27": {
      "main": [
        [
          {
            "node": "Convert to File12",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript26": {
      "main": [
        [
          {
            "node": "Convert to File15",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript36": {
      "main": [
        [
          {
            "node": "Convert to File16",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript37": {
      "main": [
        [
          {
            "node": "Convert to File17",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript24": {
      "main": [
        [
          {
            "node": "Convert to File18",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Switch19": {
      "main": [
        [
          {
            "node": "Code in JavaScript15",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Code in JavaScript17",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Code in JavaScript21",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Code in JavaScript23",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Code in JavaScript27",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Code in JavaScript26",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Code in JavaScript36",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Code in JavaScript24",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Code in JavaScript37",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript43": {
      "main": [
        [
          {
            "node": "Switch17",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Extract from File2": {
      "main": [
        [
          {
            "node": "Code in JavaScript43",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Switch17": {
      "main": [
        [
          {
            "node": "Convert to File9",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Convert to File8",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript44": {
      "main": [
        [
          {
            "node": "Switch18",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Extract from File5": {
      "main": [
        [
          {
            "node": "Code in JavaScript44",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Switch18": {
      "main": [
        [
          {
            "node": "Convert to File11",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Convert to File10",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Loop Over Items8": {
      "main": [
        [],
        [
          {
            "node": "Extract from File",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Switch15": {
      "main": [
        [
          {
            "node": "Convert to File1",
            "type": "main",
            "index": 0
          }
        ],
        [
          {
            "node": "Convert to File2",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Code in JavaScript14": {
      "main": [
        [
          {
            "node": "Filter",
            "type": "main",
            "index": 0
          }
        ]
      ]
    },
    "Merge4": {
      "main": [
        [
          {
            "node": "Code in JavaScript14",
            "type": "main",
            "index": 0
          }
        ]
      ]
    }
  },
};

/* ----------------------------------------------------------------------------- */
/* Utilities */
/* ----------------------------------------------------------------------------- */

/** Deep clone simple */
function clone(obj: any) {
  return JSON.parse(JSON.stringify(obj));
}

/** Genera un mapping name -> node (helper) */
function mapNodesByName(nodes: any[]) {
  const m: Record<string, any> = {};
  for (const n of nodes) m[n.name] = n;
  return m;
}

/**
 * Construye el bloque de extractores a partir del template.
 *
 * @param selectedExtensions Lista de extensiones seleccionadas por el usuario. Si vacía => retorna todo el bloque.
 * @param generateIdFn Función que retorna un nuevo id (p.ej. this.generateId.bind(this)).
 *
 * @returns { nodes: any[], connections: object, firstNodeName: string | null }
 */
export function buildExtractorsFromTemplate(selectedExtensions: string[] = [], generateIdFn: () => string) {
  // Copia del template
  const tpl = clone(EXTRACTORS_TEMPLATE || { nodes: [], connections: {} });
  const allNodes: any[] = tpl.nodes || [];
  const allConnections = tpl.connections || {};

  // Si no hay nodos en el template, devolvemos vacio
  if (!Array.isArray(allNodes) || allNodes.length === 0) {
    return { nodes: [], connections: {}, firstNodeName: null };
  }

  // Si selectedExtensions está vacío -> devolver todo el bloque (comportamiento actual)
  let nodesToInclude = allNodes;

  // (OPCIONAL) heurística mínima para filtrar por extensión:
  if (Array.isArray(selectedExtensions) && selectedExtensions.length > 0) {
    const extsLower = selectedExtensions.map(e => String(e).toLowerCase());
    nodesToInclude = allNodes.filter((node: any) => {
      const name = String(node.name || '').toLowerCase();
      const code = String(node.parameters?.jsCode || '').toLowerCase();
      // incluir si el nombre o el código contiene alguna de las extensiones
      return extsLower.some(ext => name.includes(ext) || code.includes(ext));
    });

    // si el filtro queda vacío, por ahora devolvemos TODO (evita retornar vacío inesperado)
    if (nodesToInclude.length === 0) nodesToInclude = allNodes;
  }

  // Regenerar ids de nodos clonados para evitar colisiones con el workflow base
  const clonedNodes = nodesToInclude.map((n: any, idx: number) => {
    const copy = clone(n);
    copy.id = generateIdFn();
    return copy;
  });

  const clonedConnections = clone(allConnections || {});

  const firstNodeName = (nodesToInclude[0] && nodesToInclude[0].name) || null;

  return {
    nodes: clonedNodes,
    connections: clonedConnections,
    firstNodeName
  };
}

/**
 * Integra los extractores en un workflow existente.
 *
 * - Inserta nodos clonados (ids regenerados) al final de workflow.nodes
 * - Hace merge (no destructivo) de workflow.connections con las conexiones del template
 * - Conecta previousNodeName -> first extractor (añade entry en workflow.connections)
 * - Inyecta configuración de homologaciones en los nodos de code
 *
 * @param workflow Objeto workflow (mutado in-place y también devuelto)
 * @param filesMeta Array con metadata de archivos (ej: [{fileName, extension, route}, ...])
 * @param generateIdFn Función para generar ids
 * @param previousNodeName Nombre del nodo desde el cual quieres conectar (ej: 'Code in JavaScript1')
 * @param homologations Configuración de transformación de datos (opcional)
 *
 * @returns workflow modificado (también muta el objeto original)
 */
export function integrateExtractorsIntoWorkflow(
  workflow: any,
  filesMeta: Array<{ fileName: string, extension?: string, route?: string }>,
  generateIdFn: () => string,
  previousNodeName = 'Code in JavaScript1',
  homologations: any[] = []
) {
  // Selecciones de extensiones basadas en filesMeta
  const selectedExts = (filesMeta || []).map(f => String(f.extension || '').toLowerCase()).filter(Boolean);

  // Obtener bloque de extractores (clonado y con ids nuevos)
  let { nodes: extNodes, connections: extConnections, firstNodeName } = buildExtractorsFromTemplate(selectedExts, generateIdFn);

  // ========== INYECTAR CONFIGURACIÓN EN NODOS DE CODE ==========
  if (Array.isArray(homologations) && homologations.length > 0) {
    // Pasar TODO el array de configuraciones, no solo la primera
    const dynamicCode = generateDynamicTransformerCode(homologations);
    
    extNodes = extNodes.map((node: any) => {
      // Reemplazar explícitamente el nodo "Code in JavaScript42"
      if (node.name === 'Code in JavaScript42' && node.type === 'n8n-nodes-base.code') {
        return {
          ...node,
          parameters: {
            ...node.parameters,
            jsCode: dynamicCode
          }
        };
      }
      return node;
    });
  }

  // Añadimos los nodos al workflow (regeneramos ids ya hecho en buildExtractorsFromTemplate)
  workflow.nodes = workflow.nodes.concat(extNodes);

  // Merge de conexiones (shallow merge). Si hay claves duplicadas se sobreescriben con extConnections
  // Esto es intencional: el bloque de extractores trae sus propias conexiones internas.
  workflow.connections = {
    ...(workflow.connections || {}),
    ...(extConnections || {})
  };

  // Asegurarse de que la entrada (previousNodeName) exista en workflow.connections
  if (!workflow.connections[previousNodeName]) {
    workflow.connections[previousNodeName] = { main: [ [] ] };
  } else if (!Array.isArray(workflow.connections[previousNodeName].main)) {
    workflow.connections[previousNodeName].main = [ [] ];
  }

  // Conectar previousNodeName -> firstNodeName (si existe)
  if (firstNodeName) {
    // Aseguramos que no exista ya la referencia exacta (evitar duplicados)
    const link = { node: firstNodeName, type: 'main', index: 0 };
    const branch = workflow.connections[previousNodeName].main[0];
    const exists = branch.some((l: any) => l.node === link.node && l.type === link.type && l.index === link.index);
    if (!exists) branch.push(link);
  }

  // Opcional: actualizar meta para incluir filesMeta y homologations
  workflow.meta = workflow.meta || {};
  workflow.meta.filesMeta = filesMeta || workflow.meta.filesMeta || [];
  workflow.meta.homologations = homologations || workflow.meta.homologations || [];

  return workflow;
}

/**
 * Genera código JavaScript dinámico basado en la configuración de transformación
 * Este código será inyectado en los nodos de "Code" en n8n
 */
function generateDynamicTransformerCode(config: any): string {
  // Si config es un array, tenemos múltiples configuraciones
  const configs = Array.isArray(config) ? config : [config];
  const configsJson = JSON.stringify(configs);
  
  return `
// ============================================
// DYNAMIC DATA TRANSFORMER V5 - Auto Generated
// Genera N archivos finales desde data unificada
// Con mapeo de columnas detectadas -> columnas de macro
// ============================================
const CONFIGS = ${configsJson};

const items = $input.all();
const output = [];

// Función auxiliar: normalizar nombres de columnas (eliminar BOM y espacios)
function normalizeColumnName(name) {
  if (!name || typeof name !== 'string') return name;
  // Eliminar BOM UTF-8 (\\uFEFF) y trim
  return name.replace(/^\\uFEFF/, '').trim();
}

// Función auxiliar: encontrar clave en objeto por nombre normalizado
function findKeyInObject(obj, searchKey) {
  const normalized = normalizeColumnName(searchKey);
  for (const key of Object.keys(obj)) {
    if (normalizeColumnName(key) === normalized) {
      return key;
    }
  }
  return searchKey; // Si no encuentra, devolver el original
}

// Función auxiliar: reemplaza placeholders en patrón
function replaceConcatPattern(pattern, rowData) {
  if (!pattern) return '';
  let result = pattern;
  const placeholderRegex = /\\{([^}]+)\\}/g;
  let match;
  while ((match = placeholderRegex.exec(pattern)) !== null) {
    const key = match[1];
    const actualKey = findKeyInObject(rowData, key);
    const value = rowData[actualKey] || '';
    result = result.replace('{' + key + '}', String(value).trim());
  }
  result = result.replace(/\\s+/g, ' ').trim();
  return result;
}

// Recolectar rows de input (todas las columnas unificadas)
let rows = [];
if (items.length === 1 && Array.isArray(items[0].json?.data)) {
  rows = items[0].json.data || [];
} else {
  rows = items.map(it => it.json || {});
}

// Procesar cada fila
for (const originalRow of rows) {
  
  // Generar un item para cada configuración de archivo
  for (let configIdx = 0; configIdx < CONFIGS.length; configIdx++) {
    const CONFIG = CONFIGS[configIdx];
    const datasetId = CONFIG.fileIndex || (configIdx + 1);
    
    // PASO 1: Construir mapeo de renombres (detectada -> macro)
    const renameMap = new Map();
    if (CONFIG.renamedColumns && Array.isArray(CONFIG.renamedColumns)) {
      for (const rename of CONFIG.renamedColumns) {
        if (rename.originalName && rename.newName) {
          renameMap.set(rename.originalName, rename.newName);
        }
      }
    }
    
    // PASO 2: Construir set de columnas excluidas
    const excludedColumns = new Set((CONFIG.excludedColumns || []).map(c => c.columnName));
    
    // PASO 3: Procesar concatenaciones aplicadas (si existen)
    const processedRow = { ...originalRow };
    const columnsUsedInConcat = new Set();
    
    if (CONFIG.appliedConcatenations && Array.isArray(CONFIG.appliedConcatenations)) {
      for (const concat of CONFIG.appliedConcatenations) {
        if (concat.columns && concat.newColumnName) {
          // Construir valor concatenado usando claves reales del objeto
          const values = concat.columns.map(col => {
            const actualKey = findKeyInObject(originalRow, col);
            return String(originalRow[actualKey] || '');
          }).filter(Boolean);
          const separator = concat.separator || '';
          processedRow[concat.newColumnName] = values.join(separator);
          
          // Marcar columnas originales para eliminar (usando claves reales)
          for (const col of concat.columns) {
            const actualKey = findKeyInObject(processedRow, col);
            columnsUsedInConcat.add(actualKey);
          }
        }
      }
      
      // Eliminar columnas originales que fueron concatenadas
      for (const col of columnsUsedInConcat) {
        delete processedRow[col];
      }
    }
    
    // PASO 4: Construir archivo final con mapeo de columnas
    const archivoFinal = {};
    const unusedData = {};
    
    for (const [detectedCol, value] of Object.entries(processedRow)) {
      // Normalizar el nombre de la columna detectada
      const normalizedDetectedCol = normalizeColumnName(detectedCol);
      
      // Buscar si está excluida (comparando normalizado)
      let isExcluded = false;
      for (const excl of excludedColumns) {
        if (normalizeColumnName(excl) === normalizedDetectedCol) {
          isExcluded = true;
          break;
        }
      }
      
      if (isExcluded) {
        // Va a "Datos no utilizados"
        unusedData[detectedCol] = value;
      } else {
        // Buscar mapeo normalizado
        let finalColumnName = detectedCol; // Por defecto, mantener nombre original
        
        for (const [mapKey, mapValue] of renameMap.entries()) {
          if (normalizeColumnName(mapKey) === normalizedDetectedCol) {
            finalColumnName = mapValue;
            break;
          }
        }
        
        archivoFinal[finalColumnName] = value;
      }
    }
    
    // PASO 5: Agregar concatenado dinámico adicional si existe patrón
    if (CONFIG.concatPattern) {
      const concatenatedValue = replaceConcatPattern(CONFIG.concatPattern, processedRow);
      const concatFieldName = CONFIG.concatFieldName || 'Nombre del cliente';
      archivoFinal[concatFieldName] = concatenatedValue;
    }
    
    // PASO 6: Agregar Datos no utilizados como JSON string
    if (Object.keys(unusedData).length > 0) {
      archivoFinal['Datos no utilizados'] = JSON.stringify(unusedData);
    }
    
    // PASO 7: Emitir item con marcador _dataset numérico
    output.push({ 
      json: { 
        ...archivoFinal,
        _dataset: String(datasetId),
        _fileName: CONFIG.fileName || \`Archivo_\${datasetId}\`
      }
    });
  }
}

return output;
`;
}

