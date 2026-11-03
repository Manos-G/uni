LIBRARY IEEE;
USE IEEE.STD_LOGIC_1164.ALL;

ENTITY reg8 IS
    PORT (
        din : IN STD_LOGIC_VECTOR(7 DOWNTO 0);
        dout : OUT STD_LOGIC_VECTOR(7 DOWNTO 0);
        clk : IN STD_LOGIC;
        rst : IN STD_LOGIC
    );
END reg8;

ARCHITECTURE rtl OF reg8 IS
BEGIN
    PROCESS (clk, rst)
    BEGIN
        IF rst = '1' THEN
            dout <= (OTHERS => '0');
        ELSIF (clk'event AND clk = '1') THEN
            dout <= din;
        END IF;
    END PROCESS;
END rtl;
