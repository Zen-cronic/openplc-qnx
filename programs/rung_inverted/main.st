(* Ladder rung, normally-closed contact --|/ %IX0.0 |--( %QX0.0 )--, written as the ST the Editor's LD-to-ST step produces. *)
PROGRAM Main
  VAR
    Button AT %IX0.0 : BOOL;
    Lamp AT %QX0.0 : BOOL;
  END_VAR
  Lamp := NOT Button;
END_PROGRAM

CONFIGURATION Config0
  RESOURCE Res0 ON PLC
    TASK task0(INTERVAL := T#20ms, PRIORITY := 0);
    PROGRAM instance0 WITH task0 : Main;
  END_RESOURCE
END_CONFIGURATION
