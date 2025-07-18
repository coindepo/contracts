describe("CoindepoReserves: ", () => {
  require("./CoindepoReserves.constructor.test");
  require("./CoindepoReserves.create_custody_part_earned_bonuses.test");
  require("./CoindepoReserves.create_custody_part_reserves.test");
  require("./CoindepoReserves.create_earn_bonus_vesting_data.test");
  require("./CoindepoReserves.batch_create_earn_bonus_vesting_data.test");
  require("./CoindepoReserves.start.test");
  require("./CoindepoReserves.claim_custody_part_earned_bonuses.test");
  require("./CoindepoReserves.claim_custody_part_reserves.test");
  require("./CoindepoReserves.claim_earned_bonuses_vesting.test");
});
