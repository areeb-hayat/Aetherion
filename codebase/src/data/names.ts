/**
 * NAME POOLS by naming culture (pin P-021). Fictional combinations: given
 * names and family names are common words of each tradition; the generator
 * (sim/people) pairs them from a seed, so no real leader is reproduced on
 * purpose. Edit freely; pools only need to be non-empty.
 *   order      'GF' given then family, 'FG' family then given
 *   slavic     family names are masculine; the women's form is derived
 *   patronym   'bin/bint' style: given + son/daughter of + father's given name
 */
export type CultureId = 'ANGLO' | 'ROMANCE' | 'GERMANIC' | 'SLAVIC' | 'ARABIC' | 'TURKIC_PERSIAN' | 'SOUTH_ASIAN' | 'SINITIC' | 'JAPANESE' | 'AFRICAN' | 'SEASIAN';

export interface NamePool {
  label: string;
  male: string[];
  female: string[];
  family: string[];
  order: 'GF' | 'FG';
  slavic?: boolean;
  patronym?: { male: string; female: string };
}

const w = (s: string) => s.split(/\s+/).filter(Boolean);

export const NAME_POOLS: Record<CultureId, NamePool> = {
  ANGLO: {
    label: 'English-speaking', order: 'GF',
    male: w('James William Henry Edward Thomas Arthur George Charles Samuel Daniel Robert Richard Walter Francis Oliver Harold Nathan Andrew Peter Gordon Duncan Ronald Philip Martin Louis Raymond Simon Gregory Howard Clifford Vernon Warren Dennis Lawrence Terence Stanley Alan Colin Malcolm Neil Ross'),
    female: w('Mary Elizabeth Margaret Catherine Eleanor Alice Victoria Charlotte Helen Susan Rebecca Florence Harriet Josephine Margot Diane Julia Sarah Naomi Rosalind Beatrice Marian Hannah Judith Patricia Eileen Frances Clara Miriam Joan Phyllis Gwen Maureen Sheila Lorraine Evelyn Audrey Vivian Ruth'),
    family: w('Ashworth Bennett Blackwood Carver Chandler Colby Crawford Dalton Davenport Ellison Fairfax Fenwick Gallagher Garrett Hadley Halloran Harlow Hastings Holloway Hutchins Kendrick Lambert Langley Lockhart Mallory Marsh Mercer Merrick Nolan Norwood Oakley Pemberton Prescott Quinn Radcliffe Reeves Rowland Sinclair Sutton Talbot Thornton Tremaine Underhill Vance Wakefield Whitaker Wilcox Winslow Yardley Abbott Barlow Cavendish Dunmore Everett Farrow Granger Hollis Kirkland Lyle Maddox Ogden Penrose Rutherford Stanton Trevelyan Whitlock'),
  },
  ROMANCE: {
    label: 'Romance-language', order: 'GF',
    male: w('Alejandro Carlos Miguel Javier Diego Rafael Mateo Andres Fernando Ricardo Luis Pablo Marco Luca Matteo Giovanni Paolo Antoine Julien Laurent Thierry Joao Tiago Bruno Rui Emilio Sergio Gustavo Eduardo Hector Ramon Alberto Claudio Dario Lorenzo Nicolas Pierre Henri Gaspard'),
    female: w('Maria Carmen Isabel Lucia Sofia Elena Valentina Camila Beatriz Ana Gabriela Paula Alessandra Giulia Chiara Francesca Claire Camille Margaux Isabelle Ines Teresa Marta Rosario Pilar Dolores Amelia Irene Silvia Monica Adriana Veronica Natalia Elisa Lourdes Constanza Renata Mirella Celeste Noemi'),
    family: w('Garcia Fernandez Gonzalez Rodriguez Lopez Martinez Sanchez Perez Gomez Navarro Ortega Romero Vargas Castillo Mendoza Herrera Rivera Cabrera Delgado Fuentes Ibarra Montoya Quiroga Salazar Zamora Silva Santos Oliveira Pereira Carvalho Almeida Rossi Bianchi Ferrari Conti Esposito Moretti Greco Ricci Marino Costa Lombardi Dubois Laurent Moreau Fontaine Girard Lefevre Mercier Roussel Beaumont Delacroix Valmont Aguirre Bermudez Cordero Duarte Espinosa Figueroa Guerrero Hidalgo Lozano Maldonado Nunez Pacheco Quintero Robles Sandoval Trujillo Urbina Valencia'),
  },
  GERMANIC: {
    label: 'German and Nordic', order: 'GF',
    male: w('Lukas Jonas Felix Maximilian Klaus Dieter Jurgen Stefan Matthias Andreas Henrik Lars Erik Magnus Anders Sven Olaf Nils Bjorn Johan Pieter Willem Joost Wolfgang Friedrich Konrad Anton Ludwig Rolf Axel Gunnar Emil Hugo Leif Ragnar Tobias Florian Sebastian'),
    female: w('Anna Greta Ingrid Sigrid Astrid Freya Helga Karin Petra Ursula Birgit Monika Heike Sabine Katarina Lena Maja Elsa Liv Solveig Hanne Marieke Annelies Johanna Brigitte Gisela Renate Elke Margit Signe Thea Ida Clara Frieda Hedwig Marlene Annika Silke'),
    family: w('Muller Schneider Fischer Weber Wagner Becker Hoffmann Schaefer Koch Richter Klein Wolf Neumann Schwarz Zimmermann Braun Kruger Hartmann Lange Werner Krause Lehmann Keller Vogel Brandt Engel Fuchs Haas Jansen de Vries Bakker Visser Smit Meijer Andersen Nielsen Hansen Larsen Pedersen Olsen Berg Lindgren Johansson Eriksson Karlsson Nilsson Bergstrom Holm Sandberg Halvorsen Solberg Strand Dahl Lund Moller Holst Vogt Albrecht Brenner Dietrich Ebert Faber Gruber Huber Jaeger'),
  },
  SLAVIC: {
    label: 'East European', order: 'GF', slavic: true,
    male: w('Alexei Dmitri Ivan Nikolai Sergei Viktor Pavel Andrei Mikhail Boris Oleg Yuri Konstantin Vladimir Roman Igor Tomas Jan Piotr Marek Krzysztof Zoran Milan Dragan Stefan Goran Branko Bogdan Vasil Todor Georgi Radu Laszlo Gyorgy Zoltan Anatoly Maxim Taras Vitaly'),
    female: w('Anastasia Natalia Olga Tatiana Svetlana Irina Elena Marina Yulia Katerina Oksana Daria Vera Lyudmila Anna Marta Agnieszka Zofia Ewa Jelena Milica Ana Vesna Mirjana Biljana Dragana Ivana Petra Tereza Lenka Eva Ilona Katalin Zsofia Galina Larisa Nadia Alina Sofia'),
    family: w('Ivanov Petrov Smirnov Kuznetsov Popov Sokolov Volkov Morozov Novikov Fedorov Orlov Lebedev Kozlov Zaitsev Belov Medvedev Komarov Titov Gromov Romanov Nowak Kowalski Wisniewski Wojcik Kaminski Lewandowski Zielinski Novak Svoboda Dvorak Cerny Horvat Kovac Babic Jovanovic Petrovic Nikolic Markovic Stoyanov Georgiev Dimitrov Popescu Ionescu Kovalenko Shevchenko Bondarenko Tkachenko Melnyk Lukashenko Kuzmin Vasilev Antonov Zhukov Mironov Safonov Tikhonov Voronin Yermolov Zhdanov Bogdanov Karpov Sobolev'),
  },
  ARABIC: {
    label: 'Arabic', order: 'GF', patronym: { male: 'bin', female: 'bint' },
    male: w('Ahmad Mohammed Omar Khalid Yusuf Ibrahim Hassan Hussein Ali Karim Tariq Faisal Nasser Samir Walid Rashid Jamal Majid Salim Adel Bashir Fadi Hani Idris Mansour Nabil Osama Rami Saad Taha Zaid Mustafa Abdullah Sultan Hamad Jaber Munir Qasim'),
    female: w('Fatima Aisha Layla Mariam Noor Salma Zainab Huda Amal Dalia Hana Ines Jamila Khadija Leila Maha Nadia Rania Samira Soraya Yasmin Zahra Amira Basma Dina Farah Ghada Hiba Lubna Muna Nawal Reem Safa Sana Thuraya Widad Abeer Rasha Siham'),
    family: w('Al-Rashid Al-Farouk Al-Haddad Al-Mansour Al-Najjar Al-Sayegh Al-Tamimi Al-Zahrani Al-Bakri Al-Hakim Al-Jabri Al-Khatib Al-Masri Al-Qasimi Al-Suwaidi Haddad Khoury Nasser Saleh Mahfouz Darwish Fakhoury Habibi Kanaan Mubarak Nahas Qabbani Rizk Sabbagh Tawil Yassin Zayed Abboud Barakat Eid Ghanem Hijazi Jaber Kassab Maalouf Naimi Obeid Rahal Shammas Touma Wehbe Zebari Hamdan Idrissi Benali Cherif Belkacem Ouali Saidi Tlemcani Mansouri'),
  },
  TURKIC_PERSIAN: {
    label: 'Turkic and Persian', order: 'GF',
    male: w('Mehmet Ahmet Mustafa Emre Kemal Murat Hakan Burak Orhan Selim Reza Ali Hossein Mahmoud Davoud Farhad Kaveh Dariush Babak Arash Behrouz Nader Omid Shahin Timur Bakyt Nurlan Aibek Rustam Farid Elchin Rovshan Tigran Levon Giorgi Davit Zurab Nika Irakli'),
    female: w('Ayse Fatma Zeynep Elif Merve Selin Leyla Shirin Parisa Mina Roya Nasrin Sepideh Azadeh Golnaz Mahsa Aigerim Dana Gulnara Zarina Madina Nigora Aysel Gunel Nare Anahit Lilit Nino Tamar Mariam Eka Ketevan Nana Dilnoza Aziza Saltanat Aliya Zhanna Venera'),
    family: w('Yilmaz Kaya Demir Celik Sahin Yildiz Aydin Ozturk Arslan Dogan Kilic Aksoy Karimi Hosseini Rahimi Mousavi Ahmadi Jafari Tehrani Shirazi Esfahani Tabrizi Nazari Rostami Bagheri Nurmatov Tashkentov Karimov Rakhimov Aliyev Mammadov Huseynov Hakobyan Petrosyan Sargsyan Beridze Kapanadze Gelashvili Abdrakhmanov Nazarbekov Satybaldiev Dzhumabaev Seitkali Orazov Berdiev Annayev Yusupov Saidov Rustamov Khodjaev'),
  },
  SOUTH_ASIAN: {
    label: 'South Asian', order: 'GF',
    male: w('Arjun Rahul Vikram Rohan Sanjay Anil Rajesh Suresh Deepak Amit Kiran Manoj Prakash Nikhil Sameer Imran Faisal Bilal Usman Zubair Tariq Naveed Kamran Hamid Nasir Rafiq Karim Anwar Sumon Tanvir Rakib Nuwan Kasun Pradeep Dinesh Bikram Sagar Tashi Pema'),
    female: w('Priya Ananya Kavita Sunita Meera Lakshmi Deepa Neha Pooja Radha Sita Anjali Divya Ayesha Fatima Sana Hina Nadia Rabia Saira Nusrat Shabnam Taslima Rokeya Salma Shirin Dilini Nimali Sewwandi Maya Sabina Pema Dolma Kunga Aminath Mariyam'),
    family: w('Sharma Verma Gupta Singh Kumar Patel Mehta Joshi Nair Menon Iyer Reddy Rao Pillai Das Chatterjee Banerjee Mukherjee Bose Sen Khan Ahmed Malik Qureshi Siddiqui Chaudhry Bhatti Mirza Hashmi Rahman Hossain Islam Chowdhury Sarker Perera Fernando Silva Jayasinghe Wickramasinghe Gurung Thapa Rai Tamang Dorji Wangchuk Naseem Shareef Kapoor Malhotra Bhatia Saxena Trivedi Desai'),
  },
  SINITIC: {
    label: 'Chinese, Korean and Vietnamese', order: 'FG',
    male: w('Wei Jian Hao Ming Lei Jun Tao Bo Feng Yong Qiang Gang Hui Xin Long Kai Min-jun Seo-jun Ji-ho Hyun-woo Dong-hyun Sung-min Jae-won Tae-yang Minh Quang Duc Hung Thanh Long Dung Tuan Hieu Kwok Chi-wai Ka-ming'),
    female: w('Li Na Mei Ling Xia Yan Hong Fang Jing Xue Yu Qing Min Hua Lan Ji-woo Seo-yeon Min-ji Ha-eun Soo-jin Eun-ji Yuna Linh Mai Lan Huong Thuy Trang Ngoc Hoa Lien Wing-yan Mei-yee Siu-ling Pei-shan Ya-ting'),
    family: w('Wang Li Zhang Liu Chen Yang Zhao Huang Zhou Wu Xu Sun Ma Zhu Hu Guo He Lin Gao Luo Zheng Liang Xie Song Tang Han Feng Deng Cao Peng Kim Lee Park Choi Jung Kang Cho Yoon Jang Lim Han Nguyen Tran Le Pham Hoang Vu Dang Bui Do Chan Lau Wong Cheung Ng Tsai Hsu Lim Tan Ong Teo Goh'),
  },
  JAPANESE: {
    label: 'Japanese', order: 'FG',
    male: w('Hiroshi Takeshi Kenji Daiki Haruto Ren Sota Yuto Kaito Ryo Shinji Masaru Akira Goro Satoshi Makoto Naoki Tadashi Kazuo Isamu Noboru Shigeru Taro Jiro Yoshio Hideo Tetsuya Koji Daisuke Tomoaki Junichi Ryota Shun Yuki Eiji Mamoru Osamu Minoru'),
    female: w('Yuki Hana Sakura Aiko Emi Haruka Mio Rina Yui Akari Kaori Mariko Noriko Sachiko Yoko Keiko Michiko Tomoko Naomi Chiyo Reiko Ayumi Misaki Natsuki Kanako Miyuki Hitomi Asuka Nanami Shiori Rei Sayuri Fumiko Hanae Kasumi Midori Mai Rika Tsubaki Ume'),
    family: w('Sato Suzuki Takahashi Tanaka Watanabe Ito Yamamoto Nakamura Kobayashi Kato Yoshida Yamada Sasaki Yamaguchi Matsumoto Inoue Kimura Hayashi Shimizu Yamazaki Mori Abe Ikeda Hashimoto Ishikawa Ogawa Goto Okada Hasegawa Murakami Kondo Ishii Saito Sakamoto Endo Aoki Fujita Nishimura Fukuda Ota Miura Fujiwara Okamoto Matsuda Nakagawa Nakano Harada Ono Tamura Takeuchi Kaneko Wada Nakayama Ishida Ueda Morita Hara Shibata Sakai Kudo Yokoyama'),
  },
  AFRICAN: {
    label: 'African', order: 'GF',
    male: w('Kwame Kofi Chinedu Emeka Oluwaseun Tunde Segun Ibrahim Musa Abdi Hussein Daniel Joseph Samuel Moses Emmanuel Thabo Sipho Themba Lungile Tendai Farai Tatenda Baraka Juma Mwangi Otieno Kamau Ouma Idrissi Moussa Ousmane Mamadou Cheikh Amadou Jean Pierre Patrice Desire Kagame'),
    female: w('Amina Fatima Chidinma Ngozi Funmilayo Adaeze Abena Akua Ama Esi Wanjiru Akinyi Nyambura Zawadi Neema Asha Halima Zainab Thandiwe Nomsa Lerato Palesa Rudo Chipo Tendai Mariama Aissatou Fatoumata Awa Binta Marie Claudine Josephine Esther Grace Hope Blessing Naledi Dineo Amara'),
    family: w('Mensah Owusu Boateng Asante Adjei Okafor Okeke Adeyemi Balogun Eze Nwosu Obi Abubakar Bello Usman Mohamud Hassan Warsame Kamau Mwangi Otieno Kiprop Mutua Banda Phiri Moyo Dube Ndlovu Nkosi Dlamini Mokoena Khumalo Zulu Diallo Traore Keita Camara Diop Sow Ndiaye Fall Kone Ouedraogo Sawadogo Kabila Mbeki Tshisekedi Kagame Habimana Niyonzima Mukasa Ssebunya Gebreselassie Tadesse Bekele Haile'),
  },
  SEASIAN: {
    label: 'Southeast Asian and Pacific', order: 'GF',
    male: w('Budi Agus Hendra Wahyu Joko Rizky Bayu Somchai Anan Prasert Chai Kittipong Nattapong Arthit Jose Juan Ramon Miguel Antonio Ferdinand Aung Kyaw Zaw Than Myint Sok Vireak Dara Sombath Khamphan Faisal Azman Hafiz Lim Wei Tevita Sione Mele Maka Viliami Losa'),
    female: w('Siti Dewi Sri Ayu Rina Wulan Ratna Kanya Napa Ploy Malee Nok Mali Maria Rosario Luz Corazon Imelda Cristina Khin Hla Nang Su Mya Sophea Chantha Bopha Vanna Noy Nurul Aishah Farah Mei Ling Sina Mele Losana Ana Seini Lupe'),
    family: w('Santoso Wijaya Susanto Pratama Hidayat Kusuma Lim Tan Saetang Srisai Chaiyaphum Boonmee Wongsakul Reyes Santos Cruz Bautista Ocampo Garcia Mendoza Aquino Villanueva Aung Htun Win Oo Naing Chhay Sok Keo Phan Souk Inthavong Abdullah Rahman Ismail Hamid Latif Tuilagi Faleolo Taufa Fifita Havili Vaipulu Toala Leota'),
  },
};
