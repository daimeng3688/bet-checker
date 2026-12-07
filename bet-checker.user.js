// ==UserScript==
 // @name         Tự động phát hiện vi phạm đặt cược v5.0
 // @namespace    local-highlight
 // @version      5.2
 // @updateURL    https://raw.githubusercontent.com/daimeng3688/bet-checker/main/bet-checker.user.js
 // @downloadURL  https://raw.githubusercontent.com/daimeng3688/bet-checker/main/bet-checker.user.js
 // @description  Phát hiện 大小单双、八码投注、十码投注、和值、点数、特码 và cảnh báo xác nhận
 // @match        *://htyl818hdbc001.com/*
 // @match        *://jxyl666888999.com/*
 // @match        *://hrmnmddf92a.mz16.cc/*
 // @grant        none
 // ==/UserScript==

(function () {
    'use strict';

    // ==========================================
    // 1. CẤU HÌNH
    // ==========================================

    const CHECK_INTERVAL = 1500;

    const IS_JXYL =
        location.hostname === 'jxyl666888999.com';

    const TARGET_GAME = '168幸运飞艇';
    const RACE_GAMES = new Set(['一分赛车','极速赛车','新IG一分赛车','新IG三分赛车','香港极速赛车','新IG极速赛车','90秒赛车','三分赛车','幸运赛车','新IG五分赛车','五分赛车','十分赛车','二分赛车']);
    const EXPAND = {大:[6,7,8,9,10], 小:[1,2,3,4,5], 单:[1,3,5,7,9], 双:[2,4,6,8,10]};
    function expanded(text, enable) {
        const nums = new Set(extractNumbers(text));
        if (enable) for (const ch of text) for (const n of EXPAND[ch] || []) nums.add(String(n).padStart(2,'0'));
        return [...nums];
    }
    function positionParts(bet) {
        const parts = bet.split('|');
        return parts.length === 10 ? parts : [];
    }

    const LANE_NAMES = [
        '冠军',
        '亚军',
        '季军',
        '第四名',
        '第五名',
        '第六名',
        '第七名',
        '第八名',
        '第九名',
        '第十名'
    ];

    // ==========================================
    // 2. GIAO DIỆN CẢNH BÁO
    // ==========================================

    const style = document.createElement('style');

    style.textContent = `
        .violation-game {
            background-color: #ffff00 !important;
            font-weight: bold !important;
        }

        .violation-bet {
            background-color: #ff3333 !important;
            color: white !important;
            font-weight: bold !important;
        }

        .violation-bet * {
            color: white !important;
        }

        .violation-label {
            display: block;
            color: white !important;
            background-color: #b91c1c;
            font-size: 12px;
            margin-top: 5px;
            padding: 3px;
            border-radius: 3px;
        }

        .violation-account {
            background-color: #dc2626 !important;
            color: white !important;
            font-weight: bold !important;
        }

        .violation-account * {
            color: white !important;
        }

        .violation-account-label {
            display: block;
            background-color: #991b1b;
            color: white !important;
            font-size: 12px;
            font-weight: bold;
            margin-top: 3px;
            padding: 2px;
            border-radius: 3px;
            white-space: nowrap;
            text-align: center;
        }
        .review-game { background: #fde68a !important; }
        .review-bet, .review-account { background: #f59e0b !important; color: #111 !important; font-weight: bold !important; }
        .review-bet *, .review-account * { color: #111 !important; }
        .review-label, .review-account-label { display:block; background:#fcd34d; color:#111 !important; font-size:12px; padding:3px; margin-top:3px; border-radius:3px; }
    `;

    document.head.appendChild(style);

    // ==========================================
    // 3. ĐỌC VÀ CHUẨN HÓA MÃ CƯỢC
    // ==========================================

    function extractNumbers(text) {

        const matches = text.match(/\d+/g) || [];

        return [...new Set(
            matches
                .map(Number)
                .filter(n => n >= 1 && n <= 10)
                .map(n => String(n).padStart(2, '0'))
        )];
    }

    // Xác định làn từ tên cách chơi

    function getLane(play) {

        const cleanPlay = play
            .replace(/\s+/g, '')
            .replace(/[信官]+$/g, '');

        const index = LANE_NAMES.indexOf(cleanPlay);

        return index === -1 ? null : index + 1;
    }

    // Phân tích cách chơi 定位胆

    function parsePositionBet(bet, enable = false) {

        const parts = bet.split('|');

        const result = new Map();

        // 9 dấu phân cách tạo thành 10 làn

        if (parts.length !== 10) {
            return result;
        }

        parts.forEach((part, index) => {

            const numbers = expanded(part, enable);

            if (numbers.length > 0) {
                result.set(index + 1, numbers);
            }
        });

        return result;
    }

    // ==========================================
    // 4. HÀM KIỂM TRA VI PHẠM
    // ==========================================

    function checkViolations() {

        // Xóa cảnh báo cũ

        document.querySelectorAll(
            '.violation-label, .violation-account-label, .review-label, .review-account-label'
        ).forEach(el => el.remove());

        document.querySelectorAll(
            '.violation-game, .violation-bet, .violation-account, .review-game, .review-bet, .review-account'
        ).forEach(el => {

            el.classList.remove(
                'violation-game',
                'violation-bet',
                'violation-account', 'review-game', 'review-bet', 'review-account'
            );
        });

        const normalGroups = new Map();
        const sumGroups = new Map();
        const specialGroups = new Map();
        const raceGroups = new Map();
        const positionOpposition = new Map();
        const reviews = new Map();
        function markReview(item, reason) {
            if (!reviews.has(item)) reviews.set(item, new Set());
            reviews.get(item).add(reason);
        }

        const laneGroups = new Map();

        const positionGroups = new Map();

        const firstAccountCells = new Map();

        const violationAccounts = new Set();

        const violations = new Map();

        // ======================================
        // 5. HÀM HỖ TRỢ
        // ======================================

        function addGroup(map, key, item) {

            if (!map.has(key)) {
                map.set(key, []);
            }

            map.get(key).push(item);
        }

        function markViolation(item, reason) {

            if (!violations.has(item)) {
                violations.set(item, new Set());
            }

            violations.get(item).add(reason);

            violationAccounts.add(item.account);
        }

        // ======================================
        // 6. ĐỌC DỮ LIỆU TRÊN WEB
        // ======================================

        document.querySelectorAll('table tbody tr')
            .forEach(row => {

                const cells = row.querySelectorAll('td');

                if (cells.length < 8) return;

                const account = cells[1].innerText
                    .replace(/\s+/g, '');

                if (!account) return;

                if (!firstAccountCells.has(account)) {
                    firstAccountCells.set(account, cells[1]);
                }

                const gameText = cells[3].innerText.trim();

                const match = gameText.match(
                    /^([^\n]+)\s*\n\s*(\d{7,})/
                );

                if (!match) return;

                const game = match[1].trim();

                const period = match[2];
                if (period.length < 10 && !game.includes("六合彩")) return;

                const play = cells[4].innerText
                    .replace(/\s+/g, '')
                    .replace(/[信官]+$/g, '');

                // Giữ khoảng trắng giữa các mã số

                const bet = cells[7].innerText.trim();

                const item = {
                    account,
                    game,
                    period,
                    play,
                    bet,
                    gameCell: cells[3],
                    betCell: cells[7]
                };

                // Nhóm kiểm tra 大小、单双

                const normalKey = JSON.stringify([
                    account,
                    game,
                    period,
                    play
                ]);

                addGroup(normalGroups, normalKey, item);
                if (game.includes("六合彩") && play === "特码") addGroup(specialGroups, normalKey, item);

                // Các quy tắc về làn chỉ dành cho
                // 168幸运飞艇

                if (play.includes('和值') || play.includes('点数')) addGroup(sumGroups, normalKey, item);
                const isRace = IS_JXYL && RACE_GAMES.has(game);
                if (game !== TARGET_GAME && !isRace) return;

                const gameKey = JSON.stringify([
                    account,
                    game,
                    period
                ]);

                // Cách chơi 定位胆

                if (play === '定位胆' || play === '定位胆') {
                    item.parts = positionParts(bet);
                    item.parts.forEach((part,i) => {
                        if (/[大小单双]/.test(part)) addGroup(positionOpposition, JSON.stringify([gameKey,i]), {item, part});
                    });
                    item.positions = parsePositionBet(bet, IS_JXYL);

                    if (item.positions.size > 0) {
                        addGroup(
                            isRace ? raceGroups : positionGroups,
                            isRace ? JSON.stringify([gameKey,"position"]) : gameKey,
                            item
                        );
                    }

                    return;
                }

                // Cách chơi 冠军 đến 第十名

                const lane = getLane(play);

                if (lane === null) return;

                const numbers = expanded(bet, IS_JXYL);

                if (numbers.length === 0) return;

                item.lane = lane;

                item.numbers = numbers;

                addGroup(isRace ? raceGroups : laneGroups, isRace ? JSON.stringify([gameKey,"lane"]) : gameKey, item);
            });

        // ======================================
        // 7. KIỂM TRA 大小对打、单双对打
        // Áp dụng cả 3 trang web
        // ======================================

        normalGroups.forEach(items => {
            // Với 定位胆 của các trò đua xe, đối đánh phải cùng làn.
            if (['定位胆','定位胆'].includes(items[0].play) && (items[0].game === TARGET_GAME || (IS_JXYL && RACE_GAMES.has(items[0].game)))) return;

            const hasBig = items.some(
                x => x.bet.includes('大')
            );

            const hasSmall = items.some(
                x => x.bet.includes('小')
            );

            const hasOdd = items.some(
                x => x.bet.includes('单')
            );

            const hasEven = items.some(
                x => x.bet.includes('双')
            );

            const sizeViolation = hasBig && hasSmall;

            const parityViolation = hasOdd && hasEven;

            items.forEach(item => {

                if (
                    sizeViolation &&
                    /[大小]/.test(item.bet)
                ) {
                    markViolation(item, '大小对打');
                }

                if (
                    parityViolation &&
                    /[单双]/.test(item.bet)
                ) {
                    markViolation(item, '单双对打');
                }
            });
        });

        // ======================================
        // 8. KIỂM TRA 冠军 ĐẾN 第十名
        // ======================================

        laneGroups.forEach(items => {

            const laneNumbers = new Map();

            const numberLanes = new Map();

            items.forEach(item => {

                if (!laneNumbers.has(item.lane)) {
                    laneNumbers.set(
                        item.lane,
                        new Set()
                    );
                }

                item.numbers.forEach(number => {

                    laneNumbers
                        .get(item.lane)
                        .add(number);

                    if (!numberLanes.has(number)) {
                        numberLanes.set(
                            number,
                            new Set()
                        );
                    }

                    numberLanes
                        .get(number)
                        .add(item.lane);
                });
            });

            // ----------------------------------
            // 8.1. Cùng một mã trên ít nhất 8 làn
            // Áp dụng cả 3 trang web
            // ----------------------------------

            numberLanes.forEach((lanes, number) => {

                if (lanes.size < 8) return;

                items.forEach(item => {

                    if (item.numbers.includes(number)) {

                        markViolation(
                            item,
                            '八码投注'
                        );
                    }
                });
            });

            // Các quy tắc bên dưới chỉ dành cho JXYL

            if (!IS_JXYL) return;

            // ----------------------------------
            // 8.2. Một làn từ 2 mã
            // và có đặt cược ở làn khác
            // ----------------------------------

            const hasMultipleNumbers =
                [...laneNumbers.values()].some(
                    numbers => numbers.size >= 2
                );

            if (
                laneNumbers.size >= 2 &&
                hasMultipleNumbers
            ) {

                items.forEach(item => {

                    markViolation(
                        item,
                        '多车道下注'
                    );
                });
            }

            // ----------------------------------
            // 8.3. Một làn từ 8 mã trở lên
            // ----------------------------------

            laneNumbers.forEach((numbers, lane) => {

                if (numbers.size < 8) return;

                items.forEach(item => {

                    if (item.lane === lane) {

                        markViolation(
                            item,
                            '单车道八码及以上'
                        );
                    }
                });
            });

            // ----------------------------------
            // 8.4. Từ 8 làn trở lên đặt cược
            // Không cần giống mã
            // ----------------------------------

            if (laneNumbers.size >= 8) {

                items.forEach(item => {

                    markViolation(
                        item,
                        '八车道及以上下注'
                    );
                });
            }
        });

        // ======================================
        // 9. KIỂM TRA 定位胆
        // ======================================

        positionGroups.forEach(items => {

            const laneNumbers = new Map();

            // Tổng hợp các mã theo từng làn

            items.forEach(item => {

                item.positions.forEach(
                    (numbers, lane) => {

                        if (!laneNumbers.has(lane)) {

                            laneNumbers.set(
                                lane,
                                new Set()
                            );
                        }

                        numbers.forEach(number => {

                            laneNumbers
                                .get(lane)
                                .add(number);
                        });
                    }
                );
            });

            // ----------------------------------
            // 9.1. Một làn từ 8 mã trở lên
            // Áp dụng cả 3 trang web
            // ----------------------------------

            laneNumbers.forEach((numbers, lane) => {

                if (numbers.size < 8) return;

                items.forEach(item => {

                    if (item.positions.has(lane)) {

                        markViolation(
                            item,
                            '单车道八码及以上'
                        );
                    }
                });
            });

            // ----------------------------------
            // 9.2. 多车道下注
            // Chỉ áp dụng cho JXYL
            // ----------------------------------

            if (IS_JXYL) {

                const hasMultipleNumbers =
                    [...laneNumbers.values()].some(
                        numbers => numbers.size >= 2
                    );

                if (
                    laneNumbers.size >= 2 &&
                    hasMultipleNumbers
                ) {

                    items.forEach(item => {

                        markViolation(
                            item,
                            '多车道下注'
                        );
                    });
                }
            }
        });

        // ======================================
        // 10. HIỂN THỊ CHI TIẾT VI PHẠM
        // ======================================

        // Quy tắc mới: đối đánh theo từng vị trí, 和值, 13 trò 赛车.
        positionOpposition.forEach(entries => {
            for (const [a,b,reason] of [['大','小','大小对打'],['单','双','单双对打']]) {
                if (entries.some(x=>x.part.includes(a)) && entries.some(x=>x.part.includes(b)))
                    entries.filter(x=>x.part.includes(a)||x.part.includes(b)).forEach(x=>markViolation(x.item,reason));
            }
        });
        sumGroups.forEach(items => {
            const nums = new Set(items.flatMap(x=>(x.bet.match(/\d+/g)||[]).map(Number)));
            if (nums.size > (IS_JXYL ? 10 : 11)) items.filter(x=>/\d/.test(x.bet)).forEach(x=>markViolation(x,x.play.includes('点数') ? '点数超码投注' : '和值超码投注'));
        });
        specialGroups.forEach(items => {
            const codes = item => (item.bet.match(/\d+/g) || []).map(Number).filter(n => n >= 1 && n <= 49);
            const nums = new Set(items.flatMap(codes));
            if (nums.size > 32) items.filter(x => codes(x).length).forEach(x => markViolation(x, '特码超码投注'));
        });
        raceGroups.forEach(items => {
            const lanes = Array.from({length:10},()=>new Set());
            const symbols = new Set();
            const contributions = new Map();
            for (const item of items) {
                const parts = item.positions || new Map([[item.lane,item.numbers]]);
                contributions.set(item,parts);
                for (const [lane,nums] of parts) {
                    nums.forEach(n=>lanes[lane-1].add(n));
                    if (/[大小单双]/.test(item.parts ? item.parts[lane-1] : item.bet)) symbols.add(lane);
                }
            }
            const counts = lanes.map(x=>x.size);
            const active = counts.filter(n=>n>0).length;
            const common = [...lanes[0]].filter(n=>lanes.every(l=>l.has(n)));
            const allRed = reason=>items.forEach(x=>markViolation(x,reason));
            const allReview = reason=>items.forEach(x=>markReview(x,reason));
            counts.forEach((n,i)=>{if(n===10) for(const [item,parts] of contributions) if(parts.has(i+1)) markViolation(item,'单车道十码投注');});
            if(common.length) for(const [item,parts] of contributions) if([...parts.values()].some(ns=>ns.some(n=>common.includes(n)))) markViolation(item,'十码投注');
            if(symbols.size>7) allReview('大小单双多车道，请确认');
            // Các nhóm nhiều mã: cảnh báo, không tự kết luận vi phạm.
            // Giữ các mẫu hợp lệ đã xác nhận, kể cả 9-0-9-0-9.
            const shape = counts.join(',');
            const isolatedNine = counts.filter(n=>n===9).length===3 && active===3 && counts.every((n,i)=>n!==9||i===0||counts[i-1]!==9);
            const pureSymbols = items.every(x=>! /\d/.test(x.bet));
            if (!isolatedNine && !(pureSymbols && symbols.size<=7) && (counts.filter(n=>n===9).length>=3 || (active>=4 && counts.filter(n=>n>=5).length>=4 && (counts.some(n=>n===9)||active>=5)))) allReview('多车道投注，请确认');
            if(active===10 && !common.length) {
                if(counts.every(n=>n===1)) {
                    const freq = new Map();
                    lanes.forEach(l=>{const n=[...l][0];freq.set(n,(freq.get(n)||0)+1);});
                    const f=[...freq.values()].sort((a,b)=>b-a);
                    if(f[0]===9 || f.length===10 || (f[0]===8 && f.length===3)) allReview('十车道投注，请确认');
                } else allReview('十车道投注，请确认');
            }
        });
        // Cảnh báo cam, ưu tiên đỏ nếu trùng.
        const reviewAccounts = new Set();
        reviews.forEach((reasons,item)=>{
            reviewAccounts.add(item.account);
            if(violations.has(item)) return;
            item.gameCell.classList.add('review-game');
            item.betCell.classList.add('review-bet');
            const label=document.createElement('span'); label.className='review-label';
            label.textContent='请确认：'+[...reasons].join(' + '); item.betCell.appendChild(label);
        });
        reviewAccounts.forEach(account=>{
            if(violationAccounts.has(account)) return;
            const cell=firstAccountCells.get(account); if(!cell)return;
            cell.classList.add('review-account');
            const label=document.createElement('span'); label.className='review-account-label'; label.textContent='⚠ 请确认投注'; cell.appendChild(label);
        });

        violations.forEach((reasons, item) => {

            item.gameCell.classList.add(
                'violation-game'
            );

            item.betCell.classList.add(
                'violation-bet'
            );

            const label = document.createElement('span');

            label.className = 'violation-label';

            label.textContent =
                '违规：' + [...reasons].join(' + ');

            item.betCell.appendChild(label);
        });

        // ======================================
        // 11. CẢNH BÁO TẠI DÒNG ĐẦU TÀI KHOẢN
        // Chỉ hiển thị ⚠ 存在违规
        // ======================================

        violationAccounts.forEach(account => {

            const firstCell =
                firstAccountCells.get(account);

            if (!firstCell) return;

            firstCell.classList.add(
                'violation-account'
            );

            const label = document.createElement('span');

            label.className =
                'violation-account-label';

            label.textContent = '⚠ 存在违规';

            firstCell.appendChild(label);
        });
    }

    // ==========================================
    // 12. TỰ ĐỘNG KIỂM TRA MỖI 1,5 GIÂY
    // ==========================================

    checkViolations();

    setInterval(checkViolations, CHECK_INTERVAL);

})();
