library IEEE;
use IEEE.STD_LOGIC_1164.all;
use IEEE.STD_LOGIC_unsigned.all;

entity debounce is
generic (N : integer := 19);
port (
  clk   : in  STD_LOGIC;
  btn   : in  STD_LOGIC;
  pulse : out STD_LOGIC
);
end debounce;

architecture rtl of debounce is
  signal s1, s2   : STD_LOGIC := '0';
  signal btn_db   : STD_LOGIC := '0';
  signal btn_prev : STD_LOGIC := '0';
  signal cnt      : STD_LOGIC_VECTOR(N downto 0) := (others => '0');
begin

process(clk)
begin
  if clk'event and clk = '1' then
    s1 <= btn;
    s2 <= s1;

    if s2 = btn_db then
      cnt <= (others => '0');
    elsif cnt(N) = '1' then
      btn_db <= s2;
      cnt <= (others => '0');
    else
      cnt <= cnt + 1;
    end if;

    btn_prev <= btn_db;
  end if;
end process;

pulse <= btn_db and not btn_prev;

end rtl;
