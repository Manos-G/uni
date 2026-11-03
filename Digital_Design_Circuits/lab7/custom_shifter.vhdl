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

BEGIN
  
  Ureg : reg8 PORT MAP(
    Din => soutbus,
    Dout => sout,
    Clk => clk,
    Rst => reset
  );

  p1 : PROCESS (shL, shR, Sin)
  BEGIN
    soutbus <= (OTHERS => '0');
    IF (shL = '1') THEN
      soutbus <= Sin(6 DOWNTO 0) & '0';
    END IF;
    IF (shR = '1') THEN
      soutbus <= '0' & Sin(7 DOWNTO 1);
    END IF;
    IF (shL = '1' AND shR = '1') THEN
      soutbus <= Sin;
    END IF;
  END PROCESS;
END beh;
