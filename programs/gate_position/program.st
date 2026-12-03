PROGRAM main
  VAR
    Tracking : BOOL;
    AtGate : BOOL;
    Target : UDINT;
    GateCounts : UDINT := 3000;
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
    _TMP_R_TRIG7100032 : R_TRIG;
    _TMP_R_TRIG7100034 : R_TRIG;
    _TMP_ADD7100026_OUT : UDINT;
    _TMP_SEL7100029_OUT : UDINT;
    _TMP_GE7100038_OUT : BOOL;
  END_VAR

  Motor := Run;
  _TMP_R_TRIG7100032(CLK := Arrival);
  _TMP_ADD7100026_OUT := ADD(Encoder, GateCounts);
  _TMP_SEL7100029_OUT := SEL(_TMP_R_TRIG7100032.Q, Target, _TMP_ADD7100026_OUT);
  Target := _TMP_SEL7100029_OUT;
  _TMP_R_TRIG7100034(CLK := Arrival);
  IF _TMP_R_TRIG7100034.Q THEN
    Tracking := TRUE; (*set*)
  END_IF;
  _TMP_GE7100038_OUT := GE(Encoder, Target);
  AtGate := _TMP_GE7100038_OUT;
  Gate := AtGate AND Tracking;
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
