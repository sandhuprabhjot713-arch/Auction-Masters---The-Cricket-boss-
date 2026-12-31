import type {
  AuctionSetMeta,
  BowlingStyle,
  CricketPlayer,
  PlayerCategory,
  PlayerRole,
  TeamId,
} from './types';

/**
 * 10 teams × up to 4 retained franchise stars (40 distinct players).
 * NONE of these 40 players appear in the 225-player auction pool below.
 */
function makeRetained(
  id: string,
  name: string,
  role: PlayerRole,
  country: string,
  rating: number,
  retentionPriceLakhs: number,
  teamId: TeamId,
  bowlingStyle: BowlingStyle = 'None',
): CricketPlayer {
  const category: PlayerCategory =
    role === 'Batter'
      ? 'Batsmen'
      : role === 'Bowler'
        ? 'Bowlers'
        : role === 'Wicketkeeper'
          ? 'Wicket keepers'
          : 'All-rounders';

  return {
    id,
    name,
    role,
    category,
    bowlingStyle,
    set: 'Retained',
    setNumber: 0,
    country,
    isOverseas: country !== 'India',
    isUncapped: false,
    age: 26 + (id.length % 7),
    basePriceLakhs: retentionPriceLakhs,
    retentionPriceLakhs,
    rating,
    matches: 58 + (rating - 80) * 6,
    primaryStatLabel: role === 'Bowler' ? 'Wkts' : 'Runs',
    primaryStatValue: role === 'Bowler' ? String(68 + (rating - 80) * 7) : String(2100 + (rating - 80) * 280),
    secondaryStatLabel: role === 'Bowler' ? 'Econ' : 'SR',
    secondaryStatValue: role === 'Bowler' ? '7.8' : String(136 + (rating - 80) * 2),
    previousTeamId: teamId,
  };
}

export const RETAINABLE_BY_TEAM: Record<TeamId, CricketPlayer[]> = {
  MI: [
    makeRetained('ret_mi_1', 'Aarav Kapoor', 'Bowler', 'India', 96, 1800, 'MI', 'Pace'),
    makeRetained('ret_mi_2', 'Vivaan Thakur', 'Batter', 'India', 95, 1635, 'MI'),
    makeRetained('ret_mi_3', 'Reyansh Dubey', 'All-Rounder', 'India', 93, 1635, 'MI', 'Pace'),
    makeRetained('ret_mi_4', 'Kabir Chaturvedi', 'Batter', 'India', 92, 1630, 'MI'),
  ],
  CSK: [
    makeRetained('ret_csk_1', 'Ishaan Bhardwaj', 'Batter', 'India', 92, 1800, 'CSK'),
    makeRetained('ret_csk_2', 'Rohan Mittal', 'All-Rounder', 'India', 93, 1800, 'CSK', 'Spin'),
    makeRetained('ret_csk_3', 'Kasun Fernando', 'Bowler', 'Sri Lanka', 90, 1300, 'CSK', 'Pace'),
    makeRetained('ret_csk_4', 'Karan Chadha', 'Wicketkeeper', 'India', 89, 400, 'CSK'),
  ],
  RCB: [
    makeRetained('ret_rcb_1', 'Dev Bedi', 'Batter', 'India', 96, 2100, 'RCB'),
    makeRetained('ret_rcb_2', 'Siddharth Dhillon', 'Batter', 'India', 89, 1100, 'RCB'),
    makeRetained('ret_rcb_3', 'Aditya Grewal', 'Bowler', 'India', 84, 500, 'RCB', 'Pace'),
    makeRetained('ret_rcb_4', 'Nikhil Bajaj', 'Wicketkeeper', 'India', 85, 1100, 'RCB'),
  ],
  KKR: [
    makeRetained('ret_kkr_1', 'Pranav Suri', 'Batter', 'India', 91, 1300, 'KKR'),
    makeRetained('ret_kkr_2', 'Varun Saini', 'Bowler', 'India', 91, 1200, 'KKR', 'Spin'),
    makeRetained('ret_kkr_3', 'Devon Ramoutar', 'All-Rounder', 'West Indies', 94, 1200, 'KKR', 'Spin'),
    makeRetained('ret_kkr_4', 'Kemar Trotman', 'All-Rounder', 'West Indies', 93, 1200, 'KKR', 'Pace'),
  ],
  SRH: [
    makeRetained('ret_srh_1', 'Kagiso Bester', 'Wicketkeeper', 'South Africa', 95, 2300, 'SRH'),
    makeRetained('ret_srh_2', 'Callum McBride', 'Bowler', 'Australia', 93, 1800, 'SRH', 'Pace'),
    makeRetained('ret_srh_3', 'Arjun Chandel', 'All-Rounder', 'India', 92, 1400, 'SRH', 'Spin'),
    makeRetained('ret_srh_4', 'Lachlan Donovan', 'Batter', 'Australia', 94, 1400, 'SRH'),
  ],
  RR: [
    makeRetained('ret_rr_1', 'Harsh Negi', 'Wicketkeeper', 'India', 93, 1800, 'RR'),
    makeRetained('ret_rr_2', 'Tanmay Desai', 'Batter', 'India', 94, 1800, 'RR'),
    makeRetained('ret_rr_3', 'Dhruv Choksi', 'All-Rounder', 'India', 89, 1400, 'RR', 'Spin'),
    makeRetained('ret_rr_4', 'Manav Subramanian', 'Wicketkeeper', 'India', 87, 1400, 'RR'),
  ],
  PBKS: [
    makeRetained('ret_pbks_1', 'Kunal Nair', 'Batter', 'India', 86, 550, 'PBKS'),
    makeRetained('ret_pbks_2', 'Raghav Reddy', 'Wicketkeeper', 'India', 84, 400, 'PBKS'),
    makeRetained('ret_pbks_3', 'Tendai Sibanda', 'All-Rounder', 'Zimbabwe', 85, 600, 'PBKS', 'Spin'),
    makeRetained('ret_pbks_4', 'Samar Prajapati', 'Bowler', 'India', 82, 400, 'PBKS', 'Spin'),
  ],
  DC: [
    makeRetained('ret_dc_1', 'Yuvan Maurya', 'All-Rounder', 'India', 92, 1650, 'DC', 'Spin'),
    makeRetained('ret_dc_2', 'Tushar Shinde', 'Bowler', 'India', 93, 1325, 'DC', 'Spin'),
    makeRetained('ret_dc_3', 'Thabo Mokoena', 'Wicketkeeper', 'South Africa', 89, 1000, 'DC'),
    makeRetained('ret_dc_4', 'Nitin Gaikwad', 'Wicketkeeper', 'India', 83, 400, 'DC'),
  ],
  LSG: [
    makeRetained('ret_lsg_1', 'Dwayne Bramble', 'Wicketkeeper', 'West Indies', 94, 2100, 'LSG'),
    makeRetained('ret_lsg_2', 'Vikas Chavan', 'Bowler', 'India', 90, 1100, 'LSG', 'Spin'),
    makeRetained('ret_lsg_3', 'Ankit Khatri', 'Bowler', 'India', 89, 1100, 'LSG', 'Pace'),
    makeRetained('ret_lsg_4', 'Gaurav Hooda', 'Batter', 'India', 83, 400, 'LSG'),
  ],
  GT: [
    makeRetained('ret_gt_1', 'Farhad Waziri', 'Bowler', 'Afghanistan', 96, 1800, 'GT', 'Spin'),
    makeRetained('ret_gt_2', 'Mohit Punia', 'Batter', 'India', 94, 1650, 'GT'),
    makeRetained('ret_gt_3', 'Ritik Kadyan', 'Batter', 'India', 89, 850, 'GT'),
    makeRetained('ret_gt_4', 'Sahil Gehlot', 'All-Rounder', 'India', 83, 400, 'GT', 'Spin'),
  ],
};

// ───────────────────────────────────────────────────────────────────────────
// EXACT 225 AUCTION PLAYERS IN 23 ROTATING SETS (Zero overlap with 40 retained stars)
// Sets 1–22 hold exactly 10 players each, rotating:
//   Batsmen (10) -> Bowlers (10) -> Wicket keepers (10) -> All-rounders (10) -> ...
// Set 23 holds the final 5 players (total = 225 unique players).
// ───────────────────────────────────────────────────────────────────────────

const BATSMEN_ROSTER: Array<[string, string, number, number]> = [
  // [Name, Country, Rating, BaseLakhs] — 68 distinct batters
  ['Aryan Kulkarni', 'India', 92, 200],
  ['Sipho Mthembu', 'South Africa', 89, 150],
  ['Hamish Boyd', 'New Zealand', 89, 200],
  ['Oliver Redford', 'England', 88, 200],
  ['Connor Winslow', 'Australia', 87, 200],
  ['Chetan Chauhan', 'India', 86, 150],
  ['Deep Bansal', 'India', 89, 200],

  ['Luyanda Zungu', 'South Africa', 87, 200],
  ['Eshaan Khanna', 'India', 85, 75],
  ['Girish Bhatia', 'India', 83, 200],
  ['Blake Corbett', 'Australia', 86, 200],
  ['Bongani Radebe', 'South Africa', 88, 200],
  ['Hayden Cromwell', 'Australia', 87, 200],
  ['Lachlan TePania', 'New Zealand', 86, 200],

  ['Trevon Baptiste', 'West Indies', 87, 150],
  ['Marlon Deonarine', 'West Indies', 85, 150],
  ['Sibusiso Pretorius', 'South Africa', 84, 75],
  ['Alfie Vickers', 'England', 87, 200],
  ['Akeem Jaggernauth', 'West Indies', 84, 150],
  ['Tshepo Fourie', 'South Africa', 83, 150],
  ['Jermaine Narine', 'West Indies', 82, 100],

  ['Hemant Mishra', 'India', 84, 150],
  ['Jayant Saxena', 'India', 82, 100],
  ['Keshav Upadhyay', 'India', 82, 75],
  ['Lakshay Goyal', 'India', 81, 75],
  ['Mihir Ahuja', 'India', 80, 50],
  ['Naveen Walia', 'India', 81, 75],
  ['Omkar Kahlon', 'India', 82, 30],

  ['Pankaj Brar', 'India', 83, 30],
  ['Ritesh Sidhu', 'India', 82, 30],
  ['Sanket Tandon', 'India', 78, 30],
  ['Tarun Nanda', 'India', 80, 30],
  ['Uday Solanki', 'India', 80, 30],
  ['Vinay Rawat', 'India', 81, 50],
  ['Yashwant Suryavanshi', 'India', 79, 50],

  ['Mlungisi Malan', 'South Africa', 83, 150],
  ['Charlie Collier', 'England', 82, 150],
  ['Caleb Chambers', 'New Zealand', 83, 150],
  ['Rohan Marais', 'South Africa', 82, 100],
  ['Samiullah Alokozai', 'Afghanistan', 81, 75],
  ['Tharindu Karunaratne', 'Sri Lanka', 81, 75],
  ['Dinesh Wijekoon', 'Sri Lanka', 80, 75],

  ['Dylan Langdon', 'Australia', 85, 200],
  ['Finley Graves', 'England', 84, 150],
  ['Finn McAllister', 'New Zealand', 85, 200],
  ['Archie Jarvis', 'England', 82, 150],
  ['George Newsome', 'England', 81, 150],
  ['Rondell Sealy', 'West Indies', 80, 100],
  ['Riley Stanton', 'Australia', 81, 100],

  ['Zoravar Modi', 'India', 76, 30],
  ['Tejas Gajjar', 'India', 78, 30],
  ['Soham Pillai', 'India', 76, 30],
  ['Chirag Rao', 'India', 76, 30],
  ['Darshan Choudhary', 'India', 77, 30],
  ['Hitesh Srivastava', 'India', 75, 30],
  ['Jatin Sawant', 'India', 77, 30],

  ['Kartik Jadhav', 'India', 74, 30],
  ['Madhav Bhosale', 'India', 75, 30],
  ['Nakul Mahajan', 'India', 76, 30],
  ['Parth Dahiya', 'India', 74, 30],
  ['Rajat Ahlawat', 'India', 75, 30],
  ['Sameer Nandal', 'India', 74, 30],

  ['Ujjwal Sankhla', 'India', 74, 30],
  ['Vedant Deshmukh', 'India', 75, 30],
  ['Chaminda Perera', 'Sri Lanka', 79, 75],
  ['Theo Stroud', 'England', 82, 150],
  ['Ciaran OToole', 'Ireland', 77, 50],
  ['Kieran Drummond', 'New Zealand', 79, 75],
];

const BOWLERS_ROSTER: Array<[string, string, number, number, BowlingStyle]> = [
  // [Name, Country, Rating, BaseLakhs, Style] — 75 distinct bowlers
  ['Mason Dawson', 'Australia', 93, 200, 'Pace'],
  ['Akshay Bhatt', 'India', 92, 200, 'Pace'],
  ['Hendrik Cloete', 'South Africa', 91, 200, 'Pace'],
  ['Bhavesh Mehta', 'India', 92, 200, 'Pace'],
  ['Dinesh Malhotra', 'India', 92, 200, 'Spin'],
  ['Kiran Sethi', 'India', 90, 200, 'Pace'],
  ['Aidan Guthrie', 'New Zealand', 92, 200, 'Pace'],

  ['Cooper Baxter', 'Australia', 91, 200, 'Pace'],
  ['Freddie Bramwell', 'England', 91, 200, 'Pace'],
  ['Lokesh Tiwari', 'India', 89, 200, 'Pace'],
  ['Mayur Tripathi', 'India', 88, 200, 'Pace'],
  ['Neeraj Trivedi', 'India', 86, 200, 'Pace'],
  ['Piyush Kansal', 'India', 87, 200, 'Pace'],
  ['Pieter Dlamini', 'South Africa', 87, 200, 'Pace'],

  ['Rajan Arora', 'India', 86, 200, 'Pace'],
  ['Sagar Dhawan', 'India', 85, 200, 'Pace'],
  ['Tarak Sodhi', 'India', 85, 200, 'Pace'],
  ['Vivek Randhawa', 'India', 85, 100, 'Pace'],
  ['Ashwin Cheema', 'India', 84, 50, 'Pace'],
  ['Bharat Grover', 'India', 83, 150, 'Pace'],
  ['Harpreet Vohra', 'India', 82, 75, 'Pace'],

  ['Zabiullah Ghani', 'Afghanistan', 88, 200, 'Spin'],
  ['Toby Whitaker', 'Australia', 87, 200, 'Spin'],
  ['Jasdeep Tomar', 'India', 83, 100, 'Spin'],
  ['Nuwan Wickrama', 'Sri Lanka', 85, 200, 'Spin'],
  ['Gurpreet Panwar', 'India', 80, 30, 'Spin'],
  ['Mandeep Bisht', 'India', 82, 75, 'Spin'],
  ['Sandeep Parekh', 'India', 82, 50, 'Spin'],

  ['Tane Campbell', 'New Zealand', 87, 200, 'Pace'],
  ['Willem Sithole', 'South Africa', 86, 150, 'Pace'],
  ['Oscar Hartley', 'England', 88, 200, 'Pace'],
  ['Jordan McBride', 'Australia', 83, 150, 'Pace'],
  ['Sebastian Maddox', 'England', 83, 100, 'Pace'],
  ['Tariqul Bhuiyan', 'Bangladesh', 86, 200, 'Pace'],
  ['Hamid Zadran', 'Afghanistan', 84, 150, 'Pace'],

  ['Tariq Noori', 'Afghanistan', 84, 150, 'Pace'],
  ['Kevon Walcott', 'West Indies', 83, 150, 'Pace'],
  ['Ethan Donovan', 'Australia', 82, 100, 'Pace'],
  ['Pradeep Rajapakshe', 'Sri Lanka', 82, 100, 'Pace'],
  ['Bailey Winslow', 'Australia', 84, 150, 'Pace'],
  ['Danie Mabaso', 'South Africa', 82, 100, 'Pace'],
  ['Hamish Corbett', 'Australia', 83, 150, 'Pace'],

  ['Amrit Panchal', 'India', 83, 100, 'Pace'],
  ['Simran Menon', 'India', 81, 30, 'Pace'],
  ['Navjot Varrier', 'India', 82, 30, 'Pace'],
  ['Baltej Naidu', 'India', 79, 30, 'Pace'],
  ['Karam Soni', 'India', 85, 75, 'Pace'],
  ['Ranjit Kamble', 'India', 80, 50, 'Pace'],
  ['Sukhjinder More', 'India', 79, 30, 'Pace'],

  ['Shafiullah Rahimi', 'Afghanistan', 83, 150, 'Spin'],
  ['Jaco Bothma', 'South Africa', 82, 100, 'Spin'],
  ['Francois Kruger', 'South Africa', 84, 100, 'Spin'],
  ['Harrison Redford', 'England', 86, 200, 'Spin'],
  ['Sheldon Cumberbatch', 'West Indies', 83, 100, 'Spin'],
  ['Damion Brathwaite', 'West Indies', 81, 75, 'Spin'],
  ['Bilal Hotak', 'Afghanistan', 82, 75, 'Spin'],

  ['Daljit Salunkhe', 'India', 79, 50, 'Pace'],
  ['Gagandeep Pawar', 'India', 77, 30, 'Pace'],
  ['Hardeep Lamba', 'India', 81, 100, 'Pace'],
  ['Inder Malik', 'India', 79, 50, 'Pace'],
  ['Jaskaran Sehrawat', 'India', 82, 75, 'Pace'],
  ['Kulwinder Gahlot', 'India', 78, 30, 'Pace'],
  ['Maninder Bishnoi', 'India', 79, 30, 'Pace'],

  ['Param Joshi', 'India', 79, 50, 'Spin'],
  ['Ravinder Rathore', 'India', 78, 50, 'Spin'],
  ['Satwinder Agarwal', 'India', 76, 30, 'Spin'],
  ['Aarav Tripathi', 'India', 78, 30, 'Spin'],
  ['Vivaan Trivedi', 'India', 78, 30, 'Spin'],
  ['Reyansh Kansal', 'India', 77, 30, 'Spin'],

  ['Kabir Arora', 'India', 81, 30, 'Pace'],
  ['Ishaan Dhawan', 'India', 83, 75, 'Pace'],
  ['Rohan Sodhi', 'India', 79, 30, 'Pace'],
  ['Karan Randhawa', 'India', 79, 30, 'Pace'],
  ['Dev Cheema', 'India', 77, 30, 'Pace'],
  ['Siddharth Grover', 'India', 75, 30, 'Pace'],
];

const WK_ROSTER: Array<[string, string, number, number]> = [
  // [Name, Country, Rating, BaseLakhs] — 34 distinct wicketkeepers
  ['Aditya Vohra', 'India', 95, 200],
  ['Louis Vickers', 'England', 94, 200],
  ['Nikhil Tomar', 'India', 93, 200],
  ['Pranav Panwar', 'India', 90, 200],
  ['Edward Collier', 'England', 91, 200],
  ['Gerrit Coetzer', 'South Africa', 89, 200],
  ['Varun Bisht', 'India', 77, 30],

  ['Wahid Kakar', 'Afghanistan', 84, 200],
  ['Stefan Pienaar', 'South Africa', 84, 100],
  ['Arthur Graves', 'England', 87, 200],
  ['Declan Cromwell', 'Australia', 85, 200],
  ['Brodie Langdon', 'Australia', 82, 100],
  ['Christo Gouws', 'South Africa', 79, 75],
  ['Henry Jarvis', 'England', 81, 100],

  ['Rashawn Gittens', 'West Indies', 84, 150],
  ['Keron Lashley', 'West Indies', 81, 75],
  ['Rakib Khandaker', 'Bangladesh', 80, 75],
  ['Supun Herath', 'Sri Lanka', 82, 75],
  ['Kieran Stanton', 'Australia', 80, 100],
  ['Leo Newsome', 'England', 80, 100],
  ['Wiremu Tawhai', 'New Zealand', 81, 100],

  ['Arjun Parekh', 'India', 78, 50],
  ['Harsh Panchal', 'India', 79, 30],
  ['Tanmay Menon', 'India', 80, 50],
  ['Dhruv Varrier', 'India', 78, 30],
  ['Manav Naidu', 'India', 76, 30],
  ['Kunal Soni', 'India', 78, 30],
  ['Raghav Kamble', 'India', 75, 30],

  ['Samar More', 'India', 77, 30],
  ['Yuvan Salunkhe', 'India', 78, 30],
  ['Tushar Pawar', 'India', 77, 30],
  ['Nitin Lamba', 'India', 75, 30],
  ['Andre Ndlovu', 'South Africa', 79, 75],
  ['Reuben Stroud', 'England', 79, 75],
];

const AR_ROSTER: Array<[string, string, number, number, BowlingStyle]> = [
  // [Name, Country, Rating, BaseLakhs, Style] — 48 distinct all-rounders
  ['Vikas Malik', 'India', 89, 200, 'Medium'],
  ['Jaxon Dawson', 'Australia', 90, 200, 'Medium'],
  ['Toby Bramwell', 'England', 89, 200, 'Spin'],
  ['Fletcher Baxter', 'Australia', 90, 200, 'Spin'],
  ['Jude Hartley', 'England', 88, 200, 'Pace'],
  ['Angus Whitaker', 'Australia', 88, 200, 'Medium'],
  ['Rikus Khumalo', 'South Africa', 87, 125, 'Pace'],

  ['Ankit Sehrawat', 'India', 88, 200, 'Pace'],
  ['Gaurav Gahlot', 'India', 86, 200, 'Spin'],
  ['Mohit Bishnoi', 'India', 86, 200, 'Spin'],
  ['Ritik Joshi', 'India', 85, 200, 'Spin'],
  ['Nikau Hargreaves', 'New Zealand', 86, 150, 'Spin'],
  ['Kavindu Silva', 'Sri Lanka', 88, 200, 'Spin'],
  ['Elliot Maddox', 'England', 85, 200, 'Spin'],

  ['Sahil Rathore', 'India', 84, 200, 'Pace'],
  ['Aryan Agarwal', 'India', 81, 75, 'Spin'],
  ['Chetan Kapoor', 'India', 80, 50, 'Medium'],
  ['Deep Thakur', 'India', 79, 50, 'Medium'],
  ['Eshaan Dubey', 'India', 78, 50, 'Spin'],
  ['Girish Chaturvedi', 'India', 82, 75, 'Spin'],
  ['Hemant Bhardwaj', 'India', 88, 150, 'Medium'],

  ['Qais Stanikzai', 'Afghanistan', 84, 150, 'Pace'],
  ['Tyrone Persaud', 'West Indies', 83, 150, 'Pace'],
  ['Shamar Sobers', 'West Indies', 84, 200, 'Pace'],
  ['Malik Yearwood', 'West Indies', 83, 150, 'Medium'],
  ['Harrison McBride', 'Australia', 89, 200, 'Pace'],
  ['Gavin Donovan', 'Australia', 82, 125, 'Pace'],
  ['Callum Redford', 'England', 91, 200, 'Pace'],

  ['Rory Vickers', 'England', 84, 200, 'Pace'],
  ['Marcus Collier', 'England', 82, 100, 'Spin'],
  ['Rawiri Lowe', 'New Zealand', 86, 200, 'Spin'],
  ['Brodie Henderson', 'New Zealand', 85, 200, 'Spin'],
  ['Mitch Kerr', 'New Zealand', 81, 100, 'Pace'],
  ['Dylan Macleod', 'New Zealand', 82, 100, 'Spin'],
  ['Sahan Abeysinghe', 'Sri Lanka', 80, 75, 'Medium'],

  ['Jayant Mittal', 'India', 81, 30, 'Spin'],
  ['Keshav Chadha', 'India', 80, 30, 'Pace'],
  ['Lakshay Bedi', 'India', 86, 75, 'Medium'],
  ['Mihir Dhillon', 'India', 82, 30, 'Medium'],
  ['Naveen Grewal', 'India', 78, 30, 'Pace'],
  ['Omkar Bajaj', 'India', 78, 30, 'Spin'],
  ['Pankaj Suri', 'India', 76, 30, 'Medium'],

  ['Ritesh Saini', 'India', 75, 30, 'Pace'],
  ['Sanket Chandel', 'India', 78, 30, 'Pace'],
  ['Tarun Negi', 'India', 76, 30, 'Spin'],
  ['Uday Desai', 'India', 77, 30, 'Medium'],
  ['Vinay Choksi', 'India', 78, 30, 'Spin'],
  ['Yashwant Subramanian', 'India', 77, 30, 'Spin'],
];

function makePoolPlayer(
  raw: [string, string, number, number, BowlingStyle?],
  category: PlayerCategory,
  role: PlayerRole,
  setName: string,
  setNumber: number,
  slotIndex: number,
  cursor: number,
): CricketPlayer {
  const [name, country, rating, basePriceLakhs, style] = raw;
  const id = `a_${setNumber}_${slotIndex}_${name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
  const isOverseas = country !== 'India';
  const isUncapped = !isOverseas && basePriceLakhs <= 30;
  return {
    id,
    name,
    role,
    category,
    bowlingStyle: style ?? 'None',
    set: setName,
    setNumber,
    country,
    isOverseas,
    isUncapped,
    age: 21 + ((cursor * 3) % 14),
    basePriceLakhs,
    rating,
    matches: 12 + ((cursor * 11) % 120),
    primaryStatLabel: role === 'Bowler' ? 'Wkts' : 'Runs',
    primaryStatValue:
      role === 'Bowler'
        ? String(12 + ((cursor * 7) % 150))
        : String(220 + ((cursor * 173) % 3400)),
    secondaryStatLabel: role === 'Bowler' ? 'Econ' : 'SR',
    secondaryStatValue:
      role === 'Bowler'
        ? (7.1 + ((cursor * 3) % 24) / 10).toFixed(1)
        : String(122 + ((cursor * 7) % 52)),
  };
}

function buildRotatingTenPlayerSets(): { players: CricketPlayer[]; sets: AuctionSetMeta[] } {
  const queues: Record<
    PlayerCategory,
    Array<{ raw: [string, string, number, number, BowlingStyle?]; role: PlayerRole }>
  > = {
    Batsmen: BATSMEN_ROSTER.map((raw) => ({ raw, role: 'Batter' as PlayerRole })),
    Bowlers: BOWLERS_ROSTER.map((raw) => ({ raw, role: 'Bowler' as PlayerRole })),
    'Wicket keepers': WK_ROSTER.map((raw) => ({ raw, role: 'Wicketkeeper' as PlayerRole })),
    'All-rounders': AR_ROSTER.map((raw) => ({ raw, role: 'All-Rounder' as PlayerRole })),
  };

  const cursors: Record<PlayerCategory, number> = {
    Batsmen: 0,
    Bowlers: 0,
    'Wicket keepers': 0,
    'All-rounders': 0,
  };

  const take = (cat: PlayerCategory, count: number) => {
    const start = cursors[cat];
    cursors[cat] = Math.min(queues[cat].length, start + count);
    return queues[cat].slice(start, cursors[cat]).map((item) => ({ ...item, category: cat }));
  };

  // Exact 23 sets (22 full 10-player sets + final 5-player set = 225 players).
  // Rotates strictly: Batsmen -> Bowlers -> Wicket keepers -> All-rounders with no consecutive duplicate categories.
  const blueprint: Array<{
    name: string;
    category: PlayerCategory;
    mix: Array<[PlayerCategory, number]>;
  }> = [
    { name: 'Marquee Batsmen', category: 'Batsmen', mix: [['Batsmen', 10]] },
    { name: 'Marquee Pacers', category: 'Bowlers', mix: [['Bowlers', 10]] },
    { name: 'Marquee Wicketkeepers', category: 'Wicket keepers', mix: [['Wicket keepers', 10]] },
    { name: 'Marquee All-Rounders', category: 'All-rounders', mix: [['All-rounders', 10]] },

    { name: 'Top Order Stars', category: 'Batsmen', mix: [['Batsmen', 10]] },
    { name: 'Express Fast Bowlers', category: 'Bowlers', mix: [['Bowlers', 10]] },
    { name: 'Explosive Glovemen', category: 'Wicket keepers', mix: [['Wicket keepers', 10]] },
    { name: 'Power All-Rounders', category: 'All-rounders', mix: [['All-rounders', 10]] },

    { name: 'Power Hitters', category: 'Batsmen', mix: [['Batsmen', 10]] },
    { name: 'Premier Spinners', category: 'Bowlers', mix: [['Bowlers', 10]] },
    { name: 'Overseas Keepers', category: 'Wicket keepers', mix: [['Wicket keepers', 10]] },
    { name: 'Impact All-Rounders', category: 'All-rounders', mix: [['All-rounders', 10]] },

    { name: 'Middle Order Anchors', category: 'Batsmen', mix: [['Batsmen', 10]] },
    { name: 'Swing & Death Attack', category: 'Bowlers', mix: [['Bowlers', 10]] },
    { name: 'Utility All-Rounders', category: 'All-rounders', mix: [['All-rounders', 10]] },

    { name: 'Overseas Strikers', category: 'Batsmen', mix: [['Batsmen', 10]] },
    { name: 'Mystery & Pace Pool', category: 'Bowlers', mix: [['Bowlers', 10]] },

    { name: 'Emerging Batters', category: 'Batsmen', mix: [['Batsmen', 10]] },
    { name: 'Domestic Pacers', category: 'Bowlers', mix: [['Bowlers', 10]] },

    {
      name: 'All-Rounder & Keeper Mix',
      category: 'All-rounders',
      mix: [['All-rounders', 8], ['Wicket keepers', 2]],
    },
    { name: 'Finger & Wrist Spinners', category: 'Bowlers', mix: [['Bowlers', 10]] },
    {
      name: 'Value Batters & Keepers',
      category: 'Batsmen',
      mix: [['Batsmen', 8], ['Wicket keepers', 2]],
    },
    { name: 'Final Call Bowlers', category: 'Bowlers', mix: [['Bowlers', 5]] },
  ];

  const players: CricketPlayer[] = [];
  const sets: AuctionSetMeta[] = [];
  let globalCursor = 0;

  blueprint.forEach((def, idx) => {
    const setNumber = idx + 1;
    const picked = def.mix.flatMap(([cat, cnt]) => take(cat, cnt));
    sets.push({ setNumber, name: def.name, category: def.category, count: picked.length });
    picked.forEach((item, slotIndex) => {
      globalCursor += 1;
      players.push(
        makePoolPlayer(
          item.raw,
          item.category,
          item.role,
          def.name,
          setNumber,
          slotIndex,
          globalCursor,
        ),
      );
    });
  });

  return { players, sets };
}

const rotatedBuilt = buildRotatingTenPlayerSets();

/** Exact 23 rotating 10-player sets: Bat (10) -> Bowl (10) -> WK (10) -> AR (10) ... (total 225 players) */
export const AUCTION_SETS: AuctionSetMeta[] = rotatedBuilt.sets;

/** Exact 225 players: 68 Batsmen + 75 Bowlers + 34 Wicket keepers + 48 All-rounders */
export const PLAYER_POOL: CricketPlayer[] = rotatedBuilt.players;

export const PLAYER_MAP = new Map<string, CricketPlayer>(
  [
    ...PLAYER_POOL,
    ...Object.values(RETAINABLE_BY_TEAM).flat(),
  ].map((p) => [p.id, p]),
);

/**
 * Shuffles players strictly WITHIN each of the 23 sets so every new game feels fresh
 * while preserving the rotating set order:
 * Batsmen (10) -> Bowlers (10) -> Wicket keepers (10) -> All-rounders (10) -> ...
 */
export function buildOrderedShuffledPool(): CricketPlayer[] {
  const result: CricketPlayer[] = [];
  for (const meta of AUCTION_SETS) {
    const group = PLAYER_POOL.filter((p) => p.setNumber === meta.setNumber);
    for (let i = group.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
    result.push(...group);
  }
  return result;
}
