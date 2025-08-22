const https = require(\'https\');\n\n// Configurações da API PixUp\nconst CLIENT_ID = \'Mendez_5541128445200271\';\nconst CLIENT_SECRET = \'538ed2a8a75d9df0df00b1776dddb9bc22a3a6b31783f91e2925ed481e6ef5bd\';\nconst API_BASE_URL = \'https://api.pixupbr.com/v2\';\n\n// Função para fazer requisições HTTP\nfunction makeRequest(url, options) {\n  return new Promise((resolve, reject) => {\n    const req = https.request(url, options, (res) => {\n      let data = \'\';\n      res.on(\'data\', (chunk) => {\n        data += chunk;\n      });\n      res.on(\'end\', () => {\n        try {\n          const jsonData = JSON.parse(data);\n          resolve({ statusCode: res.statusCode, data: jsonData });\n        } catch (error) {\n          resolve({ statusCode: res.statusCode, data: data });\n        }\n      });\n    });\n\n    req.on(\'error\', (error) => {\n      reject(error);\n    });\n\n    if (options.body) {\n      req.write(options.body);\n    }\n\n    req.end();\n  });\n}\n\n// Função para obter token de acesso\nasync function getAccessToken() {\n  const credentials = `${CLIENT_ID}:${CLIENT_SECRET}`;\n  const encodedCredentials = Buffer.from(credentials).toString(\'base64\');\n\n  const options = {\n    method: \'POST\',\n    headers: {\n      \'Authorization\': `Basic ${encodedCredentials}`\n      \'accept\': \'application/json\'\n    }\n  };\n\n  try {\n    const response = await makeRequest(`${API_BASE_URL}/oauth/token`, options);\n    \n    if (response.statusCode === 200) {\n      return response.data.access_token;\n    } else {\n      throw new Error(`Erro ao obter token: ${JSON.stringify(response.data)}`);\n    }\n  } catch (error) {\n    throw new Error(`Erro ao obter token: ${error.message}`);\n  }\n}\n\n// Função para gerar QR Code PIX\nasync function generatePixQrcode(amount, cpf) {\n  const accessToken = await getAccessToken();\n  const externalId = `dep_${Date.now()}_${Math.floor(amount * 100)}`;\n\n  const payload = {\n    amount: amount,\n    external_id: externalId,\n    postbackUrl: \


"https://webhook-url-placeholder.com/webhook",
    payerQuestion: `Depósito de R$ ${amount.toFixed(2)}`,
    payer: {
      name: "Cliente",
      document: cpf || "00000000000"
    }
  };

  const options = {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'accept': 'application/json',
      'content-type': 'application/json'
    },
    body: JSON.stringify(payload)
  };

  try {
    const response = await makeRequest(`${API_BASE_URL}/pix/qrcode`, options);
    
    if (response.statusCode === 200) {
      return response.data;
    } else {
      throw new Error(`Erro na API: ${JSON.stringify(response.data)}`);
    }
  } catch (error) {
    throw new Error(`Erro na API: ${error.message}`);
  }
}

// Handler principal da função Vercel
module.exports = async (req, res) => {
  // Configurar CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Content-Type', 'application/json');

  // Responder a requisições OPTIONS (preflight)
  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    res.end();
    return;
  }

  // Verificar se é uma requisição POST
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ success: false, error: 'Método não permitido' }));
    return;
  }

  try {
    // Parse do body da requisição
    let data;
    try {
      data = JSON.parse(req.body);
    } catch (parseError) {
      res.statusCode = 400;
      res.end(JSON.stringify({ 
        success: false, 
        error: 'Dados inválidos no corpo da requisição' 
      }));
      return;
    }

    const { amount, cpf } = data;

    // Validar dados
    if (!amount || isNaN(amount) || amount < 50) {
      res.statusCode = 400;
      res.end(JSON.stringify({ 
        success: false, 
        error: 'Valor mínimo para depósito é R$ 50,00' 
      }));
      return;
    }

    // Gerar QR Code via API PixUp
    const qrData = await generatePixQrcode(amount, cpf);

    // Responder com sucesso
    const response = {
      success: true,
      transactionId: qrData.transactionId,
      qrcode: qrData.qrcode,
      amount: amount,
      external_id: qrData.external_id,
      expiration: qrData.calendar?.expiration || 1800,
      dueDate: qrData.calendar?.dueDate
    };

    res.statusCode = 200;
    res.end(JSON.stringify(response));

  } catch (error) {
    console.error('Erro na função:', error);
    
    res.statusCode = 500;
    res.end(JSON.stringify({
      success: false,
      error: error.message || 'Erro interno do servidor'
    }));
  }
};

