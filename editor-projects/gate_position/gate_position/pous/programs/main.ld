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
    Target : UDINT;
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
      "comment": "A box breaks the arrival beam: latch the gate position as encoder count + 3000 (300 mm)",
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
              "name": "Target"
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
              "name": "Target"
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
      "comment": "...and start tracking the box",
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
            "numericId": "7100034",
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
        },
        {
          "id": "COIL_rung_3_Tracking_760",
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
            "variant": "set",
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
            "numericId": "7100035",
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
          "id": "right-rail-rung_3",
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
            "numericId": "7100036",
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
          "id": "e_left-rail-rung_3_CONTACT_rung_3_Arrival_80__left-rail_input",
          "source": "left-rail-rung_3",
          "target": "CONTACT_rung_3_Arrival_80",
          "sourceHandle": "left-rail",
          "targetHandle": "input"
        },
        {
          "id": "e_CONTACT_rung_3_Arrival_80_COIL_rung_3_Tracking_760__output_input",
          "source": "CONTACT_rung_3_Arrival_80",
          "target": "COIL_rung_3_Tracking_760",
          "sourceHandle": "output",
          "targetHandle": "input"
        },
        {
          "id": "e_COIL_rung_3_Tracking_760_right-rail-rung_3__output_right-rail",
          "source": "COIL_rung_3_Tracking_760",
          "target": "right-rail-rung_3",
          "sourceHandle": "output",
          "targetHandle": "right-rail"
        }
      ]
    },
    {
      "id": "rung_4",
      "comment": "Encoder at or past the latched position?",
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
            "numericId": "7100037",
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
          "id": "BLOCK_rung_4_GE_300",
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
            "numericId": "7100038",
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
          "id": "VAR_BLOCK_rung_4_GE_300_IN1",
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
            "numericId": "7100039",
            "variable": {
              "name": "Encoder"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_4_GE_300",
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
          "id": "VAR_BLOCK_rung_4_GE_300_IN2",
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
            "numericId": "7100040",
            "variable": {
              "name": "Target"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_4_GE_300",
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
          "id": "VAR_BLOCK_rung_4_GE_300_OUT",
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
            "numericId": "7100041",
            "variable": {
              "name": "AtGate"
            },
            "executionOrder": 0,
            "variant": "output",
            "block": {
              "id": "BLOCK_rung_4_GE_300",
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
          "id": "e_VAR_BLOCK_rung_4_GE_300_IN1_BLOCK_rung_4_GE_300__output_IN1",
          "source": "VAR_BLOCK_rung_4_GE_300_IN1",
          "target": "BLOCK_rung_4_GE_300",
          "sourceHandle": "output",
          "targetHandle": "IN1"
        },
        {
          "id": "e_VAR_BLOCK_rung_4_GE_300_IN2_BLOCK_rung_4_GE_300__output_IN2",
          "source": "VAR_BLOCK_rung_4_GE_300_IN2",
          "target": "BLOCK_rung_4_GE_300",
          "sourceHandle": "output",
          "targetHandle": "IN2"
        },
        {
          "id": "e_BLOCK_rung_4_GE_300_VAR_BLOCK_rung_4_GE_300_OUT__OUT_input",
          "source": "BLOCK_rung_4_GE_300",
          "target": "VAR_BLOCK_rung_4_GE_300_OUT",
          "sourceHandle": "OUT",
          "targetHandle": "input"
        }
      ]
    },
    {
      "id": "rung_5",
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
            "numericId": "7100042",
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
          "id": "CONTACT_rung_5_Tracking_80",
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
            "numericId": "7100043",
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
          "id": "CONTACT_rung_5_AtGate_200",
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
            "numericId": "7100044",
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
          "id": "COIL_rung_5_Gate_760",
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
            "numericId": "7100045",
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
          "id": "right-rail-rung_5",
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
            "numericId": "7100046",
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
          "id": "e_left-rail-rung_5_CONTACT_rung_5_Tracking_80__left-rail_input",
          "source": "left-rail-rung_5",
          "target": "CONTACT_rung_5_Tracking_80",
          "sourceHandle": "left-rail",
          "targetHandle": "input"
        },
        {
          "id": "e_CONTACT_rung_5_Tracking_80_CONTACT_rung_5_AtGate_200__output_input",
          "source": "CONTACT_rung_5_Tracking_80",
          "target": "CONTACT_rung_5_AtGate_200",
          "sourceHandle": "output",
          "targetHandle": "input"
        },
        {
          "id": "e_CONTACT_rung_5_AtGate_200_COIL_rung_5_Gate_760__output_input",
          "source": "CONTACT_rung_5_AtGate_200",
          "target": "COIL_rung_5_Gate_760",
          "sourceHandle": "output",
          "targetHandle": "input"
        },
        {
          "id": "e_COIL_rung_5_Gate_760_right-rail-rung_5__output_right-rail",
          "source": "COIL_rung_5_Gate_760",
          "target": "right-rail-rung_5",
          "sourceHandle": "output",
          "targetHandle": "right-rail"
        }
      ]
    },
    {
      "id": "rung_6",
      "comment": "Hold the gate out for 200 ms, then finish with this box",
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
            "numericId": "7100047",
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
          "id": "BLOCK_rung_6_TON_300",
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
                  "x": 300,
                  "y": 74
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
                  "x": 516,
                  "y": 50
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
                  "x": 516,
                  "y": 74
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
                  "x": 300,
                  "y": 50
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
                  "x": 300,
                  "y": 74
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
                  "x": 516,
                  "y": 50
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
                  "x": 516,
                  "y": 74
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
                "x": 300,
                "y": 50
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
                "x": 516,
                "y": 50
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
            "numericId": "7100048",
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
          "id": "VAR_BLOCK_rung_6_TON_300_PT",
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
            "numericId": "7100049",
            "variable": {
              "name": "T#200ms"
            },
            "executionOrder": 0,
            "variant": "input",
            "block": {
              "id": "BLOCK_rung_6_TON_300",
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
          "id": "CONTACT_rung_6_Gate_80",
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
            "numericId": "7100050",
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
        },
        {
          "id": "COIL_rung_6_Tracking_760",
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
            "variant": "reset",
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
            "numericId": "7100051",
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
            "numericId": "7100052",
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
          "id": "e_VAR_BLOCK_rung_6_TON_300_PT_BLOCK_rung_6_TON_300__output_PT",
          "source": "VAR_BLOCK_rung_6_TON_300_PT",
          "target": "BLOCK_rung_6_TON_300",
          "sourceHandle": "output",
          "targetHandle": "PT"
        },
        {
          "id": "e_left-rail-rung_6_CONTACT_rung_6_Gate_80__left-rail_input",
          "source": "left-rail-rung_6",
          "target": "CONTACT_rung_6_Gate_80",
          "sourceHandle": "left-rail",
          "targetHandle": "input"
        },
        {
          "id": "e_CONTACT_rung_6_Gate_80_BLOCK_rung_6_TON_300__output_IN",
          "source": "CONTACT_rung_6_Gate_80",
          "target": "BLOCK_rung_6_TON_300",
          "sourceHandle": "output",
          "targetHandle": "IN"
        },
        {
          "id": "e_BLOCK_rung_6_TON_300_COIL_rung_6_Tracking_760__Q_input",
          "source": "BLOCK_rung_6_TON_300",
          "target": "COIL_rung_6_Tracking_760",
          "sourceHandle": "Q",
          "targetHandle": "input"
        },
        {
          "id": "e_COIL_rung_6_Tracking_760_right-rail-rung_6__output_right-rail",
          "source": "COIL_rung_6_Tracking_760",
          "target": "right-rail-rung_6",
          "sourceHandle": "output",
          "targetHandle": "right-rail"
        }
      ]
    }
  ]
}
END_PROGRAM
