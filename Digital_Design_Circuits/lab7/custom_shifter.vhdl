LIBRARY IEEE;
USE IEEE.STD_LOGIC_1164.ALL;

ENTITY myshifter IS
  PORT (
    Sin : IN STD_LOGIC_VECTOR(7 DOWNTO 0);
    sout : OUT STD_LOGIC_VECTOR(7 DOWNTO 0);
    shL : IN STD_LOGIC;
    shR : IN STD_LOGIC;
    clk : IN STD_LOGIC;
    reset : IN STD_LOGIC
  );
END ENTITY;

ARCHITECTURE beh OF myshifter IS

  COMPONENT reg8
    PORT (
      din : IN STD_LOGIC_VECTOR(7 DOWNTO 0);
      dout : OUT STD_LOGIC_VECTOR(7 DOWNTO 0);
      clk : IN STD_LOGIC;
      rst : IN STD_LOGIC
    );
  END COMPONENT;

  SIGNAL soutbus : STD_LOGIC_VECTOR(7 DOWNTO 0);
  SIGNAL q : STD_LOGIC_VECTOR(7 DOWNTO 0); -- register output (stored value)
  SIGNAL shL_prev, shR_prev : STD_LOGIC;
  SIGNAL shL_edge, shR_edge : STD_LOGIC;

BEGIN

  Ureg : reg8 PORT MAP(
    Din => soutbus,
    Dout => q,
    Clk => clk,
    Rst => reset
  );

  sout <= q;

  -- remember last clock's button values so a press shifts only once
  edge : PROCESS (clk)
  BEGIN
    IF (clk'event AND clk = '1') THEN
      shL_prev <= shL;
      shR_prev <= shR;
    END IF;
  END PROCESS;

  shL_edge <= shL AND NOT shL_prev;
  shR_edge <= shR AND NOT shR_prev;

  -- both buttons: load Sin, one button: shift the stored value, none: hold
  p1 : PROCESS (shL, shR, shL_edge, shR_edge, Sin, q)
  BEGIN
    IF (shL = '1' AND shR = '1') THEN
      soutbus <= Sin;
    ELSIF (shL_edge = '1') THEN
      soutbus <= q(6 DOWNTO 0) & '0';
    ELSIF (shR_edge = '1') THEN
      soutbus <= '0' & q(7 DOWNTO 1);
    ELSE
      soutbus <= q;
    END IF;
  END PROCESS;
END beh;
