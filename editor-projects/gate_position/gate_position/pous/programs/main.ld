PROGRAM main
  VAR
    Arrival AT %IX0.0 : BOOL;
    GateBeam AT %IX0.1 : BOOL;
    Run AT %IX0.2 : BOOL;
    Encoder AT %ID0 : UDINT;
    Motor AT %QX0.0 : BOOL;
    Gate AT %QX0.1 : BOOL;
    Tracking : BOOL;
    AtGate : BOOL;
    Queue : ARRAY[0..15] OF UDINT;
    Head : UINT;
    Tail : UINT;
    GateCounts : UDINT := 3000;
    HoldT : TON;
  END_VAR

{
  "name": "main",
  "rungs": [
    {
      "id": "rung_1",
      "comment": "Belt runs while the run switch is on",
      "defaultBounds": [
        900,
        160
      ],
      "reactFlowViewport": [
        900,
        160
      ],
      "selectedNodes": [],
      "nodes": [
        {
          "id": "left-rail-rung_1",
          "type": "powerRail",
          "position": {
            "x": 0,
            "y": 30
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "outputConnector": {
              "glbPosition": {
                "x": 3,
                "y": 50
              },
              "relPosition": {
                "x": 3,
                "y": 20
              },
              "id": "left-rail",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100021",
            "variant": "left",
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "draggable": false,
            "selectable": false,
            "deletable": false
          },
          "width": 3,
          "height": 40,
          "measured": {
            "width": 3,
            "height": 40
          },
          "draggable": false,
          "selectable": false,
          "selected": false
        },
        {
          "id": "CONTACT_rung_1_Run_80",
          "type": "contact",
          "position": {
            "x": 80,
            "y": 38
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 80,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 104,
                  "y": 50
                },
                "relPosition": {
                  "x": 24,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "variant": "default",
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 80,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 104,
                  "y": 50
                },
                "relPosition": {
                  "x": 24,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 80,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 104,
                "y": 50
              },
              "relPosition": {
                "x": 24,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100022",
            "variable": {
              "name": "Run",
              "location": "",
              "documentation": ""
            },
            "executionOrder": 0,
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 24,
          "height": 24,
          "measured": {
            "width": 24,
            "height": 24
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "COIL_rung_1_Motor_760",
          "type": "coil",
          "position": {
            "x": 760,
            "y": 38
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 760,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 788,
                  "y": 50
                },
                "relPosition": {
                  "x": 28,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "variant": "default",
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 760,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 788,
                  "y": 50
                },
                "relPosition": {
                  "x": 28,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 760,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 788,
                "y": 50
              },
              "relPosition": {
                "x": 28,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100023",
            "variable": {
              "name": "Motor",
              "location": "",
              "documentation": ""
            },
            "executionOrder": 0,
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 28,
          "height": 24,
          "measured": {
            "width": 28,
            "height": 24
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "right-rail-rung_1",
          "type": "powerRail",
          "position": {
            "x": 900,
            "y": 30
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 903,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "right-rail",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 903,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "right-rail",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [],
            "inputConnector": {
              "glbPosition": {
                "x": 903,
                "y": 50
              },
              "relPosition": {
                "x": 3,
                "y": 20
              },
              "id": "right-rail",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "numericId": "7100024",
            "variant": "right",
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "draggable": false,
            "selectable": false,
            "deletable": false
          },
          "width": 3,
          "height": 40,
          "measured": {
            "width": 3,
            "height": 40
          },
          "draggable": false,
          "selectable": false,
          "selected": false
        }
      ],
      "edges": [
        {
          "id": "e_left-rail-rung_1_CONTACT_rung_1_Run_80__left-rail_input",
          "source": "left-rail-rung_1",
          "target": "CONTACT_rung_1_Run_80",
          "sourceHandle": "left-rail",
          "targetHandle": "input"
        },
        {
          "id": "e_CONTACT_rung_1_Run_80_COIL_rung_1_Motor_760__output_input",
          "source": "CONTACT_rung_1_Run_80",
          "target": "COIL_rung_1_Motor_760",
          "sourceHandle": "output",
          "targetHandle": "input"
        },
        {
          "id": "e_COIL_rung_1_Motor_760_right-rail-rung_1__output_right-rail",
          "source": "COIL_rung_1_Motor_760",
          "target": "right-rail-rung_1",
          "sourceHandle": "output",
          "targetHandle": "right-rail"
        }
      ]
    },
    {
      "id": "rung_2",
      "comment": "A box breaks the arrival beam: queue its gate position, encoder count + 3000 (300 mm)",
      "defaultBounds": [
        900,
        160
      ],
      "reactFlowViewport": [
        900,
        160
      ],
      "selectedNodes": [],
      "nodes": [
        {
          "id": "left-rail-rung_2",
          "type": "powerRail",
          "position": {
            "x": 0,
            "y": 30
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "outputConnector": {
              "glbPosition": {
                "x": 3,
                "y": 50
              },
              "relPosition": {
                "x": 3,
                "y": 20
              },
              "id": "left-rail",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100025",
            "variant": "left",
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "draggable": false,
            "selectable": false,
            "deletable": false
          },
          "width": 3,
          "height": 40,
          "measured": {
            "width": 3,
            "height": 40
          },
          "draggable": false,
          "selectable": false,
          "selected": false
        },
        {
          "id": "BLOCK_rung_2_ADD_200",
          "type": "block",
          "position": {
            "x": 200,
            "y": 110
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 200,
                  "y": 140
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 200,
                  "y": 164
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 416,
                  "y": 140
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 200,
                  "y": 140
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 200,
                  "y": 164
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 416,
                  "y": 140
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 200,
                "y": 140
              },
              "relPosition": {
                "x": 0,
                "y": 30
              },
              "id": "IN1",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 416,
                "y": 140
              },
              "relPosition": {
                "x": 216,
                "y": 30
              },
              "id": "OUT",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100026",
            "variant": {
              "name": "ADD",
              "type": "function",
              "documentation": "",
              "extensible": false,
              "variables": [
                {
                  "name": "IN1",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UDINT"
                  }
                },
                {
                  "name": "IN2",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UDINT"
                  }
                },
                {
                  "name": "OUT",
                  "class": "output",
                  "type": {
                    "definition": "base-type",
                    "value": "UDINT"
                  }
                }
              ]
            },
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "executionControl": false,
            "lockExecutionControl": false,
            "connectedVariables": [],
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 216,
          "height": 128,
          "measured": {
            "width": 216,
            "height": 128
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "VAR_BLOCK_rung_2_ADD_200_IN1",
          "type": "variable",
          "position": {
            "x": 60,
            "y": 140
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 170,
                  "y": 152
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 170,
                  "y": 152
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 170,
                "y": 152
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100027",
            "variable": {
              "name": "Encoder"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_2_ADD_200",
              "handleId": "IN1",
              "variableType": {
                "definition": "base-type",
                "value": "UDINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "VAR_BLOCK_rung_2_ADD_200_IN2",
          "type": "variable",
          "position": {
            "x": 60,
            "y": 164
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 170,
                  "y": 176
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 170,
                  "y": 176
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 170,
                "y": 176
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100028",
            "variable": {
              "name": "GateCounts"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_2_ADD_200",
              "handleId": "IN2",
              "variableType": {
                "definition": "base-type",
                "value": "UDINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "BLOCK_rung_2_SEL_520",
          "type": "block",
          "position": {
            "x": 520,
            "y": 20
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 520,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "G",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 520,
                  "y": 74
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN0",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 520,
                  "y": 98
                },
                "relPosition": {
                  "x": 0,
                  "y": 78
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 736,
                  "y": 50
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 520,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "G",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 520,
                  "y": 74
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN0",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 520,
                  "y": 98
                },
                "relPosition": {
                  "x": 0,
                  "y": 78
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 736,
                  "y": 50
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 520,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 30
              },
              "id": "G",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 736,
                "y": 50
              },
              "relPosition": {
                "x": 216,
                "y": 30
              },
              "id": "OUT",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100029",
            "variant": {
              "name": "SEL",
              "type": "function",
              "documentation": "",
              "extensible": false,
              "variables": [
                {
                  "name": "G",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "BOOL"
                  }
                },
                {
                  "name": "IN0",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UDINT"
                  }
                },
                {
                  "name": "IN1",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UDINT"
                  }
                },
                {
                  "name": "OUT",
                  "class": "output",
                  "type": {
                    "definition": "base-type",
                    "value": "UDINT"
                  }
                }
              ]
            },
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "executionControl": false,
            "lockExecutionControl": false,
            "connectedVariables": [],
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 216,
          "height": 128,
          "measured": {
            "width": 216,
            "height": 128
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "VAR_BLOCK_rung_2_SEL_520_IN0",
          "type": "variable",
          "position": {
            "x": 380,
            "y": 74
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 490,
                  "y": 86
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 490,
                  "y": 86
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 490,
                "y": 86
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100030",
            "variable": {
              "name": "Queue[Head]"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_2_SEL_520",
              "handleId": "IN0",
              "variableType": {
                "definition": "base-type",
                "value": "UDINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "VAR_BLOCK_rung_2_SEL_520_OUT",
          "type": "variable",
          "position": {
            "x": 760,
            "y": 50
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 760,
                  "y": 62
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 760,
                  "y": 62
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [],
            "inputConnector": {
              "glbPosition": {
                "x": 760,
                "y": 62
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": null,
            "numericId": "7100031",
            "variable": {
              "name": "Queue[Head]"
            },
            "executionOrder": 0,
            "variant": "output",
            "block": {
              "id": "BLOCK_rung_2_SEL_520",
              "handleId": "OUT",
              "variableType": {
                "definition": "base-type",
                "value": "UDINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "CONTACT_rung_2_Arrival_80",
          "type": "contact",
          "position": {
            "x": 80,
            "y": 38
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 80,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 104,
                  "y": 50
                },
                "relPosition": {
                  "x": 24,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "variant": "risingEdge",
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 80,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 104,
                  "y": 50
                },
                "relPosition": {
                  "x": 24,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 80,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 104,
                "y": 50
              },
              "relPosition": {
                "x": 24,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100032",
            "variable": {
              "name": "Arrival",
              "location": "",
              "documentation": ""
            },
            "executionOrder": 0,
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 24,
          "height": 24,
          "measured": {
            "width": 24,
            "height": 24
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        }
      ],
      "edges": [
        {
          "id": "e_VAR_BLOCK_rung_2_ADD_200_IN1_BLOCK_rung_2_ADD_200__output_IN1",
          "source": "VAR_BLOCK_rung_2_ADD_200_IN1",
          "target": "BLOCK_rung_2_ADD_200",
          "sourceHandle": "output",
          "targetHandle": "IN1"
        },
        {
          "id": "e_VAR_BLOCK_rung_2_ADD_200_IN2_BLOCK_rung_2_ADD_200__output_IN2",
          "source": "VAR_BLOCK_rung_2_ADD_200_IN2",
          "target": "BLOCK_rung_2_ADD_200",
          "sourceHandle": "output",
          "targetHandle": "IN2"
        },
        {
          "id": "e_VAR_BLOCK_rung_2_SEL_520_IN0_BLOCK_rung_2_SEL_520__output_IN0",
          "source": "VAR_BLOCK_rung_2_SEL_520_IN0",
          "target": "BLOCK_rung_2_SEL_520",
          "sourceHandle": "output",
          "targetHandle": "IN0"
        },
        {
          "id": "e_BLOCK_rung_2_ADD_200_BLOCK_rung_2_SEL_520__OUT_IN1",
          "source": "BLOCK_rung_2_ADD_200",
          "target": "BLOCK_rung_2_SEL_520",
          "sourceHandle": "OUT",
          "targetHandle": "IN1"
        },
        {
          "id": "e_BLOCK_rung_2_SEL_520_VAR_BLOCK_rung_2_SEL_520_OUT__OUT_input",
          "source": "BLOCK_rung_2_SEL_520",
          "target": "VAR_BLOCK_rung_2_SEL_520_OUT",
          "sourceHandle": "OUT",
          "targetHandle": "input"
        },
        {
          "id": "e_left-rail-rung_2_CONTACT_rung_2_Arrival_80__left-rail_input",
          "source": "left-rail-rung_2",
          "target": "CONTACT_rung_2_Arrival_80",
          "sourceHandle": "left-rail",
          "targetHandle": "input"
        },
        {
          "id": "e_CONTACT_rung_2_Arrival_80_BLOCK_rung_2_SEL_520__output_G",
          "source": "CONTACT_rung_2_Arrival_80",
          "target": "BLOCK_rung_2_SEL_520",
          "sourceHandle": "output",
          "targetHandle": "G"
        }
      ]
    },
    {
      "id": "rung_3",
      "comment": "...and move the back of the queue on by one (it holds 15 boxes)",
      "defaultBounds": [
        900,
        160
      ],
      "reactFlowViewport": [
        900,
        160
      ],
      "selectedNodes": [],
      "nodes": [
        {
          "id": "left-rail-rung_3",
          "type": "powerRail",
          "position": {
            "x": 0,
            "y": 30
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "outputConnector": {
              "glbPosition": {
                "x": 3,
                "y": 50
              },
              "relPosition": {
                "x": 3,
                "y": 20
              },
              "id": "left-rail",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100033",
            "variant": "left",
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "draggable": false,
            "selectable": false,
            "deletable": false
          },
          "width": 3,
          "height": 40,
          "measured": {
            "width": 3,
            "height": 40
          },
          "draggable": false,
          "selectable": false,
          "selected": false
        },
        {
          "id": "BLOCK_rung_3_ADD_160",
          "type": "block",
          "position": {
            "x": 160,
            "y": 110
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 160,
                  "y": 140
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 160,
                  "y": 164
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 376,
                  "y": 140
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 160,
                  "y": 140
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 160,
                  "y": 164
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 376,
                  "y": 140
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 160,
                "y": 140
              },
              "relPosition": {
                "x": 0,
                "y": 30
              },
              "id": "IN1",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 376,
                "y": 140
              },
              "relPosition": {
                "x": 216,
                "y": 30
              },
              "id": "OUT",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100034",
            "variant": {
              "name": "ADD",
              "type": "function",
              "documentation": "",
              "extensible": false,
              "variables": [
                {
                  "name": "IN1",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "IN2",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "OUT",
                  "class": "output",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                }
              ]
            },
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "executionControl": false,
            "lockExecutionControl": false,
            "connectedVariables": [],
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 216,
          "height": 128,
          "measured": {
            "width": 216,
            "height": 128
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "VAR_BLOCK_rung_3_ADD_160_IN1",
          "type": "variable",
          "position": {
            "x": 20,
            "y": 140
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 130,
                  "y": 152
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 130,
                  "y": 152
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 130,
                "y": 152
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100035",
            "variable": {
              "name": "Head"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_3_ADD_160",
              "handleId": "IN1",
              "variableType": {
                "definition": "base-type",
                "value": "UINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "VAR_BLOCK_rung_3_ADD_160_IN2",
          "type": "variable",
          "position": {
            "x": 20,
            "y": 164
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 130,
                  "y": 176
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 130,
                  "y": 176
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 130,
                "y": 176
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100036",
            "variable": {
              "name": "1"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_3_ADD_160",
              "handleId": "IN2",
              "variableType": {
                "definition": "base-type",
                "value": "UINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "BLOCK_rung_3_MOD_520",
          "type": "block",
          "position": {
            "x": 520,
            "y": 110
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 520,
                  "y": 140
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 520,
                  "y": 164
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 736,
                  "y": 140
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 520,
                  "y": 140
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 520,
                  "y": 164
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 736,
                  "y": 140
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 520,
                "y": 140
              },
              "relPosition": {
                "x": 0,
                "y": 30
              },
              "id": "IN1",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 736,
                "y": 140
              },
              "relPosition": {
                "x": 216,
                "y": 30
              },
              "id": "OUT",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100037",
            "variant": {
              "name": "MOD",
              "type": "function",
              "documentation": "",
              "extensible": false,
              "variables": [
                {
                  "name": "IN1",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "IN2",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "OUT",
                  "class": "output",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                }
              ]
            },
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "executionControl": false,
            "lockExecutionControl": false,
            "connectedVariables": [],
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 216,
          "height": 128,
          "measured": {
            "width": 216,
            "height": 128
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "VAR_BLOCK_rung_3_MOD_520_IN2",
          "type": "variable",
          "position": {
            "x": 380,
            "y": 188
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 490,
                  "y": 200
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 490,
                  "y": 200
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 490,
                "y": 200
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100038",
            "variable": {
              "name": "16"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_3_MOD_520",
              "handleId": "IN2",
              "variableType": {
                "definition": "base-type",
                "value": "UINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "BLOCK_rung_3_SEL_880",
          "type": "block",
          "position": {
            "x": 880,
            "y": 20
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 880,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "G",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 880,
                  "y": 74
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN0",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 880,
                  "y": 98
                },
                "relPosition": {
                  "x": 0,
                  "y": 78
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 1096,
                  "y": 50
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 880,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "G",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 880,
                  "y": 74
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN0",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 880,
                  "y": 98
                },
                "relPosition": {
                  "x": 0,
                  "y": 78
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 1096,
                  "y": 50
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 880,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 30
              },
              "id": "G",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 1096,
                "y": 50
              },
              "relPosition": {
                "x": 216,
                "y": 30
              },
              "id": "OUT",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100039",
            "variant": {
              "name": "SEL",
              "type": "function",
              "documentation": "",
              "extensible": false,
              "variables": [
                {
                  "name": "G",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "BOOL"
                  }
                },
                {
                  "name": "IN0",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "IN1",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "OUT",
                  "class": "output",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                }
              ]
            },
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "executionControl": false,
            "lockExecutionControl": false,
            "connectedVariables": [],
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 216,
          "height": 128,
          "measured": {
            "width": 216,
            "height": 128
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "VAR_BLOCK_rung_3_SEL_880_IN0",
          "type": "variable",
          "position": {
            "x": 740,
            "y": 74
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 850,
                  "y": 86
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 850,
                  "y": 86
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 850,
                "y": 86
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100040",
            "variable": {
              "name": "Head"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_3_SEL_880",
              "handleId": "IN0",
              "variableType": {
                "definition": "base-type",
                "value": "UINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "VAR_BLOCK_rung_3_SEL_880_OUT",
          "type": "variable",
          "position": {
            "x": 1120,
            "y": 50
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 1120,
                  "y": 62
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 1120,
                  "y": 62
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [],
            "inputConnector": {
              "glbPosition": {
                "x": 1120,
                "y": 62
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": null,
            "numericId": "7100041",
            "variable": {
              "name": "Head"
            },
            "executionOrder": 0,
            "variant": "output",
            "block": {
              "id": "BLOCK_rung_3_SEL_880",
              "handleId": "OUT",
              "variableType": {
                "definition": "base-type",
                "value": "UINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "CONTACT_rung_3_Arrival_80",
          "type": "contact",
          "position": {
            "x": 80,
            "y": 38
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 80,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 104,
                  "y": 50
                },
                "relPosition": {
                  "x": 24,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "variant": "risingEdge",
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 80,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 104,
                  "y": 50
                },
                "relPosition": {
                  "x": 24,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 80,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 104,
                "y": 50
              },
              "relPosition": {
                "x": 24,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100042",
            "variable": {
              "name": "Arrival",
              "location": "",
              "documentation": ""
            },
            "executionOrder": 0,
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 24,
          "height": 24,
          "measured": {
            "width": 24,
            "height": 24
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        }
      ],
      "edges": [
        {
          "id": "e_VAR_BLOCK_rung_3_ADD_160_IN1_BLOCK_rung_3_ADD_160__output_IN1",
          "source": "VAR_BLOCK_rung_3_ADD_160_IN1",
          "target": "BLOCK_rung_3_ADD_160",
          "sourceHandle": "output",
          "targetHandle": "IN1"
        },
        {
          "id": "e_VAR_BLOCK_rung_3_ADD_160_IN2_BLOCK_rung_3_ADD_160__output_IN2",
          "source": "VAR_BLOCK_rung_3_ADD_160_IN2",
          "target": "BLOCK_rung_3_ADD_160",
          "sourceHandle": "output",
          "targetHandle": "IN2"
        },
        {
          "id": "e_BLOCK_rung_3_ADD_160_BLOCK_rung_3_MOD_520__OUT_IN1",
          "source": "BLOCK_rung_3_ADD_160",
          "target": "BLOCK_rung_3_MOD_520",
          "sourceHandle": "OUT",
          "targetHandle": "IN1"
        },
        {
          "id": "e_VAR_BLOCK_rung_3_MOD_520_IN2_BLOCK_rung_3_MOD_520__output_IN2",
          "source": "VAR_BLOCK_rung_3_MOD_520_IN2",
          "target": "BLOCK_rung_3_MOD_520",
          "sourceHandle": "output",
          "targetHandle": "IN2"
        },
        {
          "id": "e_VAR_BLOCK_rung_3_SEL_880_IN0_BLOCK_rung_3_SEL_880__output_IN0",
          "source": "VAR_BLOCK_rung_3_SEL_880_IN0",
          "target": "BLOCK_rung_3_SEL_880",
          "sourceHandle": "output",
          "targetHandle": "IN0"
        },
        {
          "id": "e_BLOCK_rung_3_MOD_520_BLOCK_rung_3_SEL_880__OUT_IN1",
          "source": "BLOCK_rung_3_MOD_520",
          "target": "BLOCK_rung_3_SEL_880",
          "sourceHandle": "OUT",
          "targetHandle": "IN1"
        },
        {
          "id": "e_BLOCK_rung_3_SEL_880_VAR_BLOCK_rung_3_SEL_880_OUT__OUT_input",
          "source": "BLOCK_rung_3_SEL_880",
          "target": "VAR_BLOCK_rung_3_SEL_880_OUT",
          "sourceHandle": "OUT",
          "targetHandle": "input"
        },
        {
          "id": "e_left-rail-rung_3_CONTACT_rung_3_Arrival_80__left-rail_input",
          "source": "left-rail-rung_3",
          "target": "CONTACT_rung_3_Arrival_80",
          "sourceHandle": "left-rail",
          "targetHandle": "input"
        },
        {
          "id": "e_CONTACT_rung_3_Arrival_80_BLOCK_rung_3_SEL_880__output_G",
          "source": "CONTACT_rung_3_Arrival_80",
          "target": "BLOCK_rung_3_SEL_880",
          "sourceHandle": "output",
          "targetHandle": "G"
        }
      ]
    },
    {
      "id": "rung_4",
      "comment": "A box is tracked while the queue is not empty",
      "defaultBounds": [
        900,
        160
      ],
      "reactFlowViewport": [
        900,
        160
      ],
      "selectedNodes": [],
      "nodes": [
        {
          "id": "left-rail-rung_4",
          "type": "powerRail",
          "position": {
            "x": 0,
            "y": 30
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "outputConnector": {
              "glbPosition": {
                "x": 3,
                "y": 50
              },
              "relPosition": {
                "x": 3,
                "y": 20
              },
              "id": "left-rail",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100043",
            "variant": "left",
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "draggable": false,
            "selectable": false,
            "deletable": false
          },
          "width": 3,
          "height": 40,
          "measured": {
            "width": 3,
            "height": 40
          },
          "draggable": false,
          "selectable": false,
          "selected": false
        },
        {
          "id": "BLOCK_rung_4_NE_300",
          "type": "block",
          "position": {
            "x": 300,
            "y": 20
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 300,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 300,
                  "y": 74
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 516,
                  "y": 50
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 300,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 300,
                  "y": 74
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 516,
                  "y": 50
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 300,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 30
              },
              "id": "IN1",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 516,
                "y": 50
              },
              "relPosition": {
                "x": 216,
                "y": 30
              },
              "id": "OUT",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100044",
            "variant": {
              "name": "NE",
              "type": "function",
              "documentation": "",
              "extensible": false,
              "variables": [
                {
                  "name": "IN1",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "IN2",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "OUT",
                  "class": "output",
                  "type": {
                    "definition": "base-type",
                    "value": "BOOL"
                  }
                }
              ]
            },
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "executionControl": false,
            "lockExecutionControl": false,
            "connectedVariables": [],
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 216,
          "height": 128,
          "measured": {
            "width": 216,
            "height": 128
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "VAR_BLOCK_rung_4_NE_300_IN1",
          "type": "variable",
          "position": {
            "x": 160,
            "y": 50
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 270,
                  "y": 62
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 270,
                  "y": 62
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 270,
                "y": 62
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100045",
            "variable": {
              "name": "Head"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_4_NE_300",
              "handleId": "IN1",
              "variableType": {
                "definition": "base-type",
                "value": "UINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "VAR_BLOCK_rung_4_NE_300_IN2",
          "type": "variable",
          "position": {
            "x": 160,
            "y": 74
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 270,
                  "y": 86
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 270,
                  "y": 86
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 270,
                "y": 86
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100046",
            "variable": {
              "name": "Tail"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_4_NE_300",
              "handleId": "IN2",
              "variableType": {
                "definition": "base-type",
                "value": "UINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "VAR_BLOCK_rung_4_NE_300_OUT",
          "type": "variable",
          "position": {
            "x": 540,
            "y": 50
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 540,
                  "y": 62
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 540,
                  "y": 62
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [],
            "inputConnector": {
              "glbPosition": {
                "x": 540,
                "y": 62
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": null,
            "numericId": "7100047",
            "variable": {
              "name": "Tracking"
            },
            "executionOrder": 0,
            "variant": "output",
            "block": {
              "id": "BLOCK_rung_4_NE_300",
              "handleId": "OUT",
              "variableType": {
                "definition": "base-type",
                "value": "BOOL"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        }
      ],
      "edges": [
        {
          "id": "e_VAR_BLOCK_rung_4_NE_300_IN1_BLOCK_rung_4_NE_300__output_IN1",
          "source": "VAR_BLOCK_rung_4_NE_300_IN1",
          "target": "BLOCK_rung_4_NE_300",
          "sourceHandle": "output",
          "targetHandle": "IN1"
        },
        {
          "id": "e_VAR_BLOCK_rung_4_NE_300_IN2_BLOCK_rung_4_NE_300__output_IN2",
          "source": "VAR_BLOCK_rung_4_NE_300_IN2",
          "target": "BLOCK_rung_4_NE_300",
          "sourceHandle": "output",
          "targetHandle": "IN2"
        },
        {
          "id": "e_BLOCK_rung_4_NE_300_VAR_BLOCK_rung_4_NE_300_OUT__OUT_input",
          "source": "BLOCK_rung_4_NE_300",
          "target": "VAR_BLOCK_rung_4_NE_300_OUT",
          "sourceHandle": "OUT",
          "targetHandle": "input"
        }
      ]
    },
    {
      "id": "rung_5",
      "comment": "Encoder at or past the gate position of the box at the front of the queue?",
      "defaultBounds": [
        900,
        160
      ],
      "reactFlowViewport": [
        900,
        160
      ],
      "selectedNodes": [],
      "nodes": [
        {
          "id": "left-rail-rung_5",
          "type": "powerRail",
          "position": {
            "x": 0,
            "y": 30
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "outputConnector": {
              "glbPosition": {
                "x": 3,
                "y": 50
              },
              "relPosition": {
                "x": 3,
                "y": 20
              },
              "id": "left-rail",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100048",
            "variant": "left",
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "draggable": false,
            "selectable": false,
            "deletable": false
          },
          "width": 3,
          "height": 40,
          "measured": {
            "width": 3,
            "height": 40
          },
          "draggable": false,
          "selectable": false,
          "selected": false
        },
        {
          "id": "BLOCK_rung_5_GE_300",
          "type": "block",
          "position": {
            "x": 300,
            "y": 20
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 300,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 300,
                  "y": 74
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 516,
                  "y": 50
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 300,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 300,
                  "y": 74
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 516,
                  "y": 50
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 300,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 30
              },
              "id": "IN1",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 516,
                "y": 50
              },
              "relPosition": {
                "x": 216,
                "y": 30
              },
              "id": "OUT",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100049",
            "variant": {
              "name": "GE",
              "type": "function",
              "documentation": "",
              "extensible": false,
              "variables": [
                {
                  "name": "IN1",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UDINT"
                  }
                },
                {
                  "name": "IN2",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UDINT"
                  }
                },
                {
                  "name": "OUT",
                  "class": "output",
                  "type": {
                    "definition": "base-type",
                    "value": "BOOL"
                  }
                }
              ]
            },
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "executionControl": false,
            "lockExecutionControl": false,
            "connectedVariables": [],
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 216,
          "height": 128,
          "measured": {
            "width": 216,
            "height": 128
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "VAR_BLOCK_rung_5_GE_300_IN1",
          "type": "variable",
          "position": {
            "x": 160,
            "y": 50
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 270,
                  "y": 62
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 270,
                  "y": 62
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 270,
                "y": 62
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100050",
            "variable": {
              "name": "Encoder"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_5_GE_300",
              "handleId": "IN1",
              "variableType": {
                "definition": "base-type",
                "value": "UDINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "VAR_BLOCK_rung_5_GE_300_IN2",
          "type": "variable",
          "position": {
            "x": 160,
            "y": 74
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 270,
                  "y": 86
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 270,
                  "y": 86
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 270,
                "y": 86
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100051",
            "variable": {
              "name": "Queue[Tail]"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_5_GE_300",
              "handleId": "IN2",
              "variableType": {
                "definition": "base-type",
                "value": "UDINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "VAR_BLOCK_rung_5_GE_300_OUT",
          "type": "variable",
          "position": {
            "x": 540,
            "y": 50
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 540,
                  "y": 62
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 540,
                  "y": 62
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [],
            "inputConnector": {
              "glbPosition": {
                "x": 540,
                "y": 62
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": null,
            "numericId": "7100052",
            "variable": {
              "name": "AtGate"
            },
            "executionOrder": 0,
            "variant": "output",
            "block": {
              "id": "BLOCK_rung_5_GE_300",
              "handleId": "OUT",
              "variableType": {
                "definition": "base-type",
                "value": "BOOL"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        }
      ],
      "edges": [
        {
          "id": "e_VAR_BLOCK_rung_5_GE_300_IN1_BLOCK_rung_5_GE_300__output_IN1",
          "source": "VAR_BLOCK_rung_5_GE_300_IN1",
          "target": "BLOCK_rung_5_GE_300",
          "sourceHandle": "output",
          "targetHandle": "IN1"
        },
        {
          "id": "e_VAR_BLOCK_rung_5_GE_300_IN2_BLOCK_rung_5_GE_300__output_IN2",
          "source": "VAR_BLOCK_rung_5_GE_300_IN2",
          "target": "BLOCK_rung_5_GE_300",
          "sourceHandle": "output",
          "targetHandle": "IN2"
        },
        {
          "id": "e_BLOCK_rung_5_GE_300_VAR_BLOCK_rung_5_GE_300_OUT__OUT_input",
          "source": "BLOCK_rung_5_GE_300",
          "target": "VAR_BLOCK_rung_5_GE_300_OUT",
          "sourceHandle": "OUT",
          "targetHandle": "input"
        }
      ]
    },
    {
      "id": "rung_6",
      "comment": "Position trigger: open the gate when the tracked box reaches the gate",
      "defaultBounds": [
        900,
        160
      ],
      "reactFlowViewport": [
        900,
        160
      ],
      "selectedNodes": [],
      "nodes": [
        {
          "id": "left-rail-rung_6",
          "type": "powerRail",
          "position": {
            "x": 0,
            "y": 30
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "outputConnector": {
              "glbPosition": {
                "x": 3,
                "y": 50
              },
              "relPosition": {
                "x": 3,
                "y": 20
              },
              "id": "left-rail",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100053",
            "variant": "left",
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "draggable": false,
            "selectable": false,
            "deletable": false
          },
          "width": 3,
          "height": 40,
          "measured": {
            "width": 3,
            "height": 40
          },
          "draggable": false,
          "selectable": false,
          "selected": false
        },
        {
          "id": "CONTACT_rung_6_Tracking_80",
          "type": "contact",
          "position": {
            "x": 80,
            "y": 38
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 80,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 104,
                  "y": 50
                },
                "relPosition": {
                  "x": 24,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "variant": "default",
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 80,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 104,
                  "y": 50
                },
                "relPosition": {
                  "x": 24,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 80,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 104,
                "y": 50
              },
              "relPosition": {
                "x": 24,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100054",
            "variable": {
              "name": "Tracking",
              "location": "",
              "documentation": ""
            },
            "executionOrder": 0,
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 24,
          "height": 24,
          "measured": {
            "width": 24,
            "height": 24
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "CONTACT_rung_6_AtGate_200",
          "type": "contact",
          "position": {
            "x": 200,
            "y": 38
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 200,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 224,
                  "y": 50
                },
                "relPosition": {
                  "x": 24,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "variant": "default",
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 200,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 224,
                  "y": 50
                },
                "relPosition": {
                  "x": 24,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 200,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 224,
                "y": 50
              },
              "relPosition": {
                "x": 24,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100055",
            "variable": {
              "name": "AtGate",
              "location": "",
              "documentation": ""
            },
            "executionOrder": 0,
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 24,
          "height": 24,
          "measured": {
            "width": 24,
            "height": 24
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "COIL_rung_6_Gate_760",
          "type": "coil",
          "position": {
            "x": 760,
            "y": 38
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 760,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 788,
                  "y": 50
                },
                "relPosition": {
                  "x": 28,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "variant": "default",
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 760,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 788,
                  "y": 50
                },
                "relPosition": {
                  "x": 28,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 760,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 788,
                "y": 50
              },
              "relPosition": {
                "x": 28,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100056",
            "variable": {
              "name": "Gate",
              "location": "",
              "documentation": ""
            },
            "executionOrder": 0,
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 28,
          "height": 24,
          "measured": {
            "width": 28,
            "height": 24
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "right-rail-rung_6",
          "type": "powerRail",
          "position": {
            "x": 900,
            "y": 30
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 903,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "right-rail",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 903,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "right-rail",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [],
            "inputConnector": {
              "glbPosition": {
                "x": 903,
                "y": 50
              },
              "relPosition": {
                "x": 3,
                "y": 20
              },
              "id": "right-rail",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "numericId": "7100057",
            "variant": "right",
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "draggable": false,
            "selectable": false,
            "deletable": false
          },
          "width": 3,
          "height": 40,
          "measured": {
            "width": 3,
            "height": 40
          },
          "draggable": false,
          "selectable": false,
          "selected": false
        }
      ],
      "edges": [
        {
          "id": "e_left-rail-rung_6_CONTACT_rung_6_Tracking_80__left-rail_input",
          "source": "left-rail-rung_6",
          "target": "CONTACT_rung_6_Tracking_80",
          "sourceHandle": "left-rail",
          "targetHandle": "input"
        },
        {
          "id": "e_CONTACT_rung_6_Tracking_80_CONTACT_rung_6_AtGate_200__output_input",
          "source": "CONTACT_rung_6_Tracking_80",
          "target": "CONTACT_rung_6_AtGate_200",
          "sourceHandle": "output",
          "targetHandle": "input"
        },
        {
          "id": "e_CONTACT_rung_6_AtGate_200_COIL_rung_6_Gate_760__output_input",
          "source": "CONTACT_rung_6_AtGate_200",
          "target": "COIL_rung_6_Gate_760",
          "sourceHandle": "output",
          "targetHandle": "input"
        },
        {
          "id": "e_COIL_rung_6_Gate_760_right-rail-rung_6__output_right-rail",
          "source": "COIL_rung_6_Gate_760",
          "target": "right-rail-rung_6",
          "sourceHandle": "output",
          "targetHandle": "right-rail"
        }
      ]
    },
    {
      "id": "rung_7",
      "comment": "Hold the gate out for 200 ms, then finish with this box: the next one in the queue is tracked",
      "defaultBounds": [
        900,
        160
      ],
      "reactFlowViewport": [
        900,
        160
      ],
      "selectedNodes": [],
      "nodes": [
        {
          "id": "left-rail-rung_7",
          "type": "powerRail",
          "position": {
            "x": 0,
            "y": 30
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 3,
                  "y": 50
                },
                "relPosition": {
                  "x": 3,
                  "y": 20
                },
                "id": "left-rail",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "outputConnector": {
              "glbPosition": {
                "x": 3,
                "y": 50
              },
              "relPosition": {
                "x": 3,
                "y": 20
              },
              "id": "left-rail",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100058",
            "variant": "left",
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "draggable": false,
            "selectable": false,
            "deletable": false
          },
          "width": 3,
          "height": 40,
          "measured": {
            "width": 3,
            "height": 40
          },
          "draggable": false,
          "selectable": false,
          "selected": false
        },
        {
          "id": "BLOCK_rung_7_TON_200",
          "type": "block",
          "position": {
            "x": 200,
            "y": 200
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 200,
                  "y": 230
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 200,
                  "y": 254
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "PT",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 416,
                  "y": 230
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "Q",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              },
              {
                "glbPosition": {
                  "x": 416,
                  "y": 254
                },
                "relPosition": {
                  "x": 216,
                  "y": 54
                },
                "id": "ET",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 200,
                  "y": 230
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 200,
                  "y": 254
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "PT",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 416,
                  "y": 230
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "Q",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              },
              {
                "glbPosition": {
                  "x": 416,
                  "y": 254
                },
                "relPosition": {
                  "x": 216,
                  "y": 54
                },
                "id": "ET",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 200,
                "y": 230
              },
              "relPosition": {
                "x": 0,
                "y": 30
              },
              "id": "IN",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 416,
                "y": 230
              },
              "relPosition": {
                "x": 216,
                "y": 30
              },
              "id": "Q",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100059",
            "variant": {
              "name": "TON",
              "type": "function-block",
              "documentation": "",
              "extensible": false,
              "variables": [
                {
                  "name": "IN",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "BOOL"
                  }
                },
                {
                  "name": "PT",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "TIME"
                  }
                },
                {
                  "name": "Q",
                  "class": "output",
                  "type": {
                    "definition": "base-type",
                    "value": "BOOL"
                  }
                },
                {
                  "name": "ET",
                  "class": "output",
                  "type": {
                    "definition": "base-type",
                    "value": "TIME"
                  }
                }
              ]
            },
            "variable": {
              "name": "HoldT"
            },
            "executionOrder": 0,
            "executionControl": false,
            "lockExecutionControl": false,
            "connectedVariables": [],
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 216,
          "height": 128,
          "measured": {
            "width": 216,
            "height": 128
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "VAR_BLOCK_rung_7_TON_200_PT",
          "type": "variable",
          "position": {
            "x": 60,
            "y": 254
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 170,
                  "y": 266
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 170,
                  "y": 266
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 170,
                "y": 266
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100060",
            "variable": {
              "name": "T#200ms"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_7_TON_200",
              "handleId": "PT",
              "variableType": {
                "definition": "base-type",
                "value": "TIME"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "BLOCK_rung_7_ADD_520",
          "type": "block",
          "position": {
            "x": 520,
            "y": 110
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 520,
                  "y": 140
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 520,
                  "y": 164
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 736,
                  "y": 140
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 520,
                  "y": 140
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 520,
                  "y": 164
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 736,
                  "y": 140
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 520,
                "y": 140
              },
              "relPosition": {
                "x": 0,
                "y": 30
              },
              "id": "IN1",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 736,
                "y": 140
              },
              "relPosition": {
                "x": 216,
                "y": 30
              },
              "id": "OUT",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100061",
            "variant": {
              "name": "ADD",
              "type": "function",
              "documentation": "",
              "extensible": false,
              "variables": [
                {
                  "name": "IN1",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "IN2",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "OUT",
                  "class": "output",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                }
              ]
            },
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "executionControl": false,
            "lockExecutionControl": false,
            "connectedVariables": [],
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 216,
          "height": 128,
          "measured": {
            "width": 216,
            "height": 128
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "VAR_BLOCK_rung_7_ADD_520_IN1",
          "type": "variable",
          "position": {
            "x": 380,
            "y": 140
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 490,
                  "y": 152
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 490,
                  "y": 152
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 490,
                "y": 152
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100062",
            "variable": {
              "name": "Tail"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_7_ADD_520",
              "handleId": "IN1",
              "variableType": {
                "definition": "base-type",
                "value": "UINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "VAR_BLOCK_rung_7_ADD_520_IN2",
          "type": "variable",
          "position": {
            "x": 380,
            "y": 164
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 490,
                  "y": 176
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 490,
                  "y": 176
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 490,
                "y": 176
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100063",
            "variable": {
              "name": "1"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_7_ADD_520",
              "handleId": "IN2",
              "variableType": {
                "definition": "base-type",
                "value": "UINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "BLOCK_rung_7_MOD_880",
          "type": "block",
          "position": {
            "x": 880,
            "y": 110
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 880,
                  "y": 140
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 880,
                  "y": 164
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 1096,
                  "y": 140
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 880,
                  "y": 140
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 880,
                  "y": 164
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN2",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 1096,
                  "y": 140
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 880,
                "y": 140
              },
              "relPosition": {
                "x": 0,
                "y": 30
              },
              "id": "IN1",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 1096,
                "y": 140
              },
              "relPosition": {
                "x": 216,
                "y": 30
              },
              "id": "OUT",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100064",
            "variant": {
              "name": "MOD",
              "type": "function",
              "documentation": "",
              "extensible": false,
              "variables": [
                {
                  "name": "IN1",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "IN2",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "OUT",
                  "class": "output",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                }
              ]
            },
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "executionControl": false,
            "lockExecutionControl": false,
            "connectedVariables": [],
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 216,
          "height": 128,
          "measured": {
            "width": 216,
            "height": 128
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "VAR_BLOCK_rung_7_MOD_880_IN2",
          "type": "variable",
          "position": {
            "x": 740,
            "y": 188
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 850,
                  "y": 200
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 850,
                  "y": 200
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 850,
                "y": 200
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100065",
            "variable": {
              "name": "16"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_7_MOD_880",
              "handleId": "IN2",
              "variableType": {
                "definition": "base-type",
                "value": "UINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "BLOCK_rung_7_SEL_1240",
          "type": "block",
          "position": {
            "x": 1240,
            "y": 20
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 1240,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "G",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 1240,
                  "y": 74
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN0",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 1240,
                  "y": 98
                },
                "relPosition": {
                  "x": 0,
                  "y": 78
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 1456,
                  "y": 50
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 1240,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 30
                },
                "id": "G",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 1240,
                  "y": 74
                },
                "relPosition": {
                  "x": 0,
                  "y": 54
                },
                "id": "IN0",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 1240,
                  "y": 98
                },
                "relPosition": {
                  "x": 0,
                  "y": 78
                },
                "id": "IN1",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 1456,
                  "y": 50
                },
                "relPosition": {
                  "x": 216,
                  "y": 30
                },
                "id": "OUT",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 1240,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 30
              },
              "id": "G",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 1456,
                "y": 50
              },
              "relPosition": {
                "x": 216,
                "y": 30
              },
              "id": "OUT",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100066",
            "variant": {
              "name": "SEL",
              "type": "function",
              "documentation": "",
              "extensible": false,
              "variables": [
                {
                  "name": "G",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "BOOL"
                  }
                },
                {
                  "name": "IN0",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "IN1",
                  "class": "input",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                },
                {
                  "name": "OUT",
                  "class": "output",
                  "type": {
                    "definition": "base-type",
                    "value": "UINT"
                  }
                }
              ]
            },
            "variable": {
              "name": ""
            },
            "executionOrder": 0,
            "executionControl": false,
            "lockExecutionControl": false,
            "connectedVariables": [],
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 216,
          "height": 128,
          "measured": {
            "width": 216,
            "height": 128
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        },
        {
          "id": "VAR_BLOCK_rung_7_SEL_1240_IN0",
          "type": "variable",
          "position": {
            "x": 1100,
            "y": 74
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 1210,
                  "y": 86
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputHandles": [],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 1210,
                  "y": 86
                },
                "relPosition": {
                  "x": 110,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": null,
            "outputConnector": {
              "glbPosition": {
                "x": 1210,
                "y": 86
              },
              "relPosition": {
                "x": 110,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100067",
            "variable": {
              "name": "Tail"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_7_SEL_1240",
              "handleId": "IN0",
              "variableType": {
                "definition": "base-type",
                "value": "UINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "VAR_BLOCK_rung_7_SEL_1240_OUT",
          "type": "variable",
          "position": {
            "x": 1480,
            "y": 50
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 1480,
                  "y": 62
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 1480,
                  "y": 62
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [],
            "inputConnector": {
              "glbPosition": {
                "x": 1480,
                "y": 62
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": null,
            "numericId": "7100068",
            "variable": {
              "name": "Tail"
            },
            "executionOrder": 0,
            "variant": "output",
            "block": {
              "id": "BLOCK_rung_7_SEL_1240",
              "handleId": "OUT",
              "variableType": {
                "definition": "base-type",
                "value": "UINT"
              }
            },
            "draggable": false,
            "selectable": true,
            "deletable": false
          },
          "width": 110,
          "height": 24,
          "measured": {
            "width": 110,
            "height": 24
          }
        },
        {
          "id": "CONTACT_rung_7_Gate_80",
          "type": "contact",
          "position": {
            "x": 80,
            "y": 38
          },
          "data": {
            "handles": [
              {
                "glbPosition": {
                  "x": 80,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              },
              {
                "glbPosition": {
                  "x": 104,
                  "y": 50
                },
                "relPosition": {
                  "x": 24,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "variant": "default",
            "inputHandles": [
              {
                "glbPosition": {
                  "x": 80,
                  "y": 50
                },
                "relPosition": {
                  "x": 0,
                  "y": 12
                },
                "id": "input",
                "position": "left",
                "isConnectable": false,
                "type": "target",
                "style": {
                  "left": -3
                }
              }
            ],
            "outputHandles": [
              {
                "glbPosition": {
                  "x": 104,
                  "y": 50
                },
                "relPosition": {
                  "x": 24,
                  "y": 12
                },
                "id": "output",
                "position": "right",
                "isConnectable": false,
                "type": "source",
                "style": {
                  "right": -3
                }
              }
            ],
            "inputConnector": {
              "glbPosition": {
                "x": 80,
                "y": 50
              },
              "relPosition": {
                "x": 0,
                "y": 12
              },
              "id": "input",
              "position": "left",
              "isConnectable": false,
              "type": "target",
              "style": {
                "left": -3
              }
            },
            "outputConnector": {
              "glbPosition": {
                "x": 104,
                "y": 50
              },
              "relPosition": {
                "x": 24,
                "y": 12
              },
              "id": "output",
              "position": "right",
              "isConnectable": false,
              "type": "source",
              "style": {
                "right": -3
              }
            },
            "numericId": "7100069",
            "variable": {
              "name": "Gate",
              "location": "",
              "documentation": ""
            },
            "executionOrder": 0,
            "draggable": true,
            "selectable": true,
            "deletable": true
          },
          "width": 24,
          "height": 24,
          "measured": {
            "width": 24,
            "height": 24
          },
          "draggable": true,
          "selectable": true,
          "selected": false
        }
      ],
      "edges": [
        {
          "id": "e_VAR_BLOCK_rung_7_TON_200_PT_BLOCK_rung_7_TON_200__output_PT",
          "source": "VAR_BLOCK_rung_7_TON_200_PT",
          "target": "BLOCK_rung_7_TON_200",
          "sourceHandle": "output",
          "targetHandle": "PT"
        },
        {
          "id": "e_VAR_BLOCK_rung_7_ADD_520_IN1_BLOCK_rung_7_ADD_520__output_IN1",
          "source": "VAR_BLOCK_rung_7_ADD_520_IN1",
          "target": "BLOCK_rung_7_ADD_520",
          "sourceHandle": "output",
          "targetHandle": "IN1"
        },
        {
          "id": "e_VAR_BLOCK_rung_7_ADD_520_IN2_BLOCK_rung_7_ADD_520__output_IN2",
          "source": "VAR_BLOCK_rung_7_ADD_520_IN2",
          "target": "BLOCK_rung_7_ADD_520",
          "sourceHandle": "output",
          "targetHandle": "IN2"
        },
        {
          "id": "e_BLOCK_rung_7_ADD_520_BLOCK_rung_7_MOD_880__OUT_IN1",
          "source": "BLOCK_rung_7_ADD_520",
          "target": "BLOCK_rung_7_MOD_880",
          "sourceHandle": "OUT",
          "targetHandle": "IN1"
        },
        {
          "id": "e_VAR_BLOCK_rung_7_MOD_880_IN2_BLOCK_rung_7_MOD_880__output_IN2",
          "source": "VAR_BLOCK_rung_7_MOD_880_IN2",
          "target": "BLOCK_rung_7_MOD_880",
          "sourceHandle": "output",
          "targetHandle": "IN2"
        },
        {
          "id": "e_VAR_BLOCK_rung_7_SEL_1240_IN0_BLOCK_rung_7_SEL_1240__output_IN0",
          "source": "VAR_BLOCK_rung_7_SEL_1240_IN0",
          "target": "BLOCK_rung_7_SEL_1240",
          "sourceHandle": "output",
          "targetHandle": "IN0"
        },
        {
          "id": "e_BLOCK_rung_7_MOD_880_BLOCK_rung_7_SEL_1240__OUT_IN1",
          "source": "BLOCK_rung_7_MOD_880",
          "target": "BLOCK_rung_7_SEL_1240",
          "sourceHandle": "OUT",
          "targetHandle": "IN1"
        },
        {
          "id": "e_BLOCK_rung_7_SEL_1240_VAR_BLOCK_rung_7_SEL_1240_OUT__OUT_input",
          "source": "BLOCK_rung_7_SEL_1240",
          "target": "VAR_BLOCK_rung_7_SEL_1240_OUT",
          "sourceHandle": "OUT",
          "targetHandle": "input"
        },
        {
          "id": "e_left-rail-rung_7_CONTACT_rung_7_Gate_80__left-rail_input",
          "source": "left-rail-rung_7",
          "target": "CONTACT_rung_7_Gate_80",
          "sourceHandle": "left-rail",
          "targetHandle": "input"
        },
        {
          "id": "e_CONTACT_rung_7_Gate_80_BLOCK_rung_7_TON_200__output_IN",
          "source": "CONTACT_rung_7_Gate_80",
          "target": "BLOCK_rung_7_TON_200",
          "sourceHandle": "output",
          "targetHandle": "IN"
        },
        {
          "id": "e_BLOCK_rung_7_TON_200_BLOCK_rung_7_SEL_1240__Q_G",
          "source": "BLOCK_rung_7_TON_200",
          "target": "BLOCK_rung_7_SEL_1240",
          "sourceHandle": "Q",
          "targetHandle": "G"
        }
      ]
    }
  ]
}
END_PROGRAM
