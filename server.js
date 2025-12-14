const express = require('express');
const cors = require('cors');
const prices = require('./data');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// ПОИСК ЦЕНЫ
function getMatrixPrice(type, width, height) {
    if (!prices.windows[type]) return 0;

    const data = prices.windows[type];
    const wIndex = data.widths.findIndex(w => w >= width);
    if (wIndex === -1) return 0; 

    const availableHeights = Object.keys(data.matrix).map(Number).sort((a,b) => a - b);
    const hKey = availableHeights.find(h => h >= height);
    if (!hKey) return 0; 

    return data.matrix[hKey][wIndex];
}

// РАСЧЕТ
function calculateItem(item) {
    if (!item) return { error: "Нет данных" };

    const { 
        type, width, height, houseType, floor, hasElevator, 
        sillWidth, flashingWidth, hasSlopes, hasMosquito, isSingleGlass
    } = item;

    console.log(`Считаем: ${type} ${width}x${height}`);

    // 1. ИЗДЕЛИЕ (ЕВРО)
    let basePriceEUR = getMatrixPrice(type, width, height);
    if (isSingleGlass) basePriceEUR *= (1 - prices.extras.spoDiscount);

    let sillCostEUR = 0;
    if (sillWidth) {
        const sSizes = Object.keys(prices.sills).map(Number).sort((a,b)=>a-b);
        const sKey = sSizes.find(s => s >= sillWidth) || sSizes[sSizes.length-1];
        const len = (width + 100) / 1000;
        sillCostEUR = (prices.sills[sKey] * len) + prices.extras.sillFix;
    }

    let flashingCostEUR = 0;
    if (flashingWidth) {
        const fSizes = Object.keys(prices.flashings).map(Number).sort((a,b)=>a-b);
        const fKey = fSizes.find(f => f >= flashingWidth) || fSizes[fSizes.length-1];
        const len = (width + 60) / 1000;
        flashingCostEUR = (prices.flashings[fKey] * len) + prices.extras.flashingFix;
    }

    const totalEUR = basePriceEUR + 
                     prices.extras.delivery + 
                     prices.extras.bonus + 
                     prices.extras.psul + 
                     sillCostEUR + 
                     flashingCostEUR;

    let productPriceBYN = Math.ceil(totalEUR * prices.currencyRate);
    if (hasMosquito) productPriceBYN += 25; 

    // 2. МОНТАЖ (BYN)
    let installPriceBYN = 0;
    let hKey = (houseType === 'brick') ? 'brick' : (houseType === 'panel' ? 'panel' : 'other');
    let baseInstallRate = 0;
    
    // Если алюминий
    if (type.startsWith('alum')) {
         baseInstallRate = 135; 
    } else {
         baseInstallRate = prices.installation[hKey] || 69;
    }
    
    installPriceBYN += baseInstallRate;

    if (height > 1700 || width > 2500) {
        installPriceBYN *= prices.extras.installFees.nonStandard;
    }

    let slopeCost = 0;
    if (hasSlopes) {
        slopeCost = prices.slopes[hKey] || 0;
        installPriceBYN += slopeCost;
    }

    installPriceBYN += prices.extras.installFees.perWindow;

    let liftCost = 0;
    if (floor > 2 && !hasElevator) {
        liftCost = prices.extras.installFees.floor;
        installPriceBYN += liftCost;
    }

    const details = {
        base: `База (таблица): ${basePriceEUR.toFixed(2)} евро`,
        formulas: [
            `Доставка: ${prices.extras.delivery}`,
            `Бонус: ${prices.extras.bonus}`,
            `ПСУЛ: ${prices.extras.psul}`
        ],
        sills: sillWidth ? `Подоконник: ${sillCostEUR.toFixed(2)} евро` : null,
        flashings: flashingWidth ? `Отлив: ${flashingCostEUR.toFixed(2)} евро` : null,
        totalEuro: `Всего евро: ${totalEUR.toFixed(2)}`,
        rate: `Курс: ${prices.currencyRate}`,
        productTotal: `ИЗДЕЛИЕ: ${productPriceBYN} BYN`,
        installBase: `Монтаж (база): ${baseInstallRate} BYN`,
        installAddons: [],
        installTotal: `МОНТАЖ ИТОГО: ${Math.ceil(installPriceBYN)} BYN`
    };

    if (hasSlopes) details.installAddons.push(`Откосы: +${slopeCost}`);
    details.installAddons.push(`Сбор за окно: +${prices.extras.installFees.perWindow}`);
    if (liftCost > 0) details.installAddons.push(`Подъем: +${liftCost}`);
    if (height > 1700 || width > 2500) details.installAddons.push(`Нестандарт: +50%`);

    return {
        productPrice: productPriceBYN,
        installPrice: Math.ceil(installPriceBYN),
        total: productPriceBYN + Math.ceil(installPriceBYN),
        breakdown: details
    };
}

app.post('/calculate', (req, res) => {
    try {
        const result = calculateItem(req.body);
        res.json(result);
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: "Ошибка сервера" });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});