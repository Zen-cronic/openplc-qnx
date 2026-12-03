PROGRAM main
  VAR
    Tracking : BOOL;
    DelayT : TON;
    HoldT : TON;
  END_VAR
  VAR
    Arrival AT %IX0.0 : BOOL;
    GateBeam AT %IX0.1 : BOOL;
    Run AT %IX0.2 : BOOL;
    Encoder AT %ID0 : UDINT;
    Motor AT %QX0.0 : BOOL;
    Gate AT %QX0.1 : BOOL;
  END_VAR
  VAR
    _TMP_R_TRIG7100006 : R_TRIG;
  END_VAR

  Motor := Run;
  _TMP_R_TRIG7100006(CLK := Arrival);
  IF _TMP_R_TRIG7100006.Q THEN
    Tracking := TRUE; (*set*)
  END_IF;
  DelayT(IN := Tracking, PT := T#1500ms);
  Gate := DelayT.Q;
  HoldT(IN := Gate, PT := T#200ms);
  IF HoldT.Q THEN
    Tracking := FALSE; (*reset*)
  END_IF;
END_PROGRAM


CONFIGURATION Config0

  RESOURCE Res0 ON PLC
    TASK task0(INTERVAL := T#10ms,PRIORITY := 1);
    PROGRAM instance0 WITH task0 : main;
  END_RESOURCE
END_CONFIGURATION
