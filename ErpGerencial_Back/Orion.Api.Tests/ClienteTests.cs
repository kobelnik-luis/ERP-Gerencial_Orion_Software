using System.Net;
using System.Text.Json;
using Orion.Api.Tests.Infra;

namespace Orion.Api.Tests;

/// <summary>Cadastro de cliente: o campo "Valor" (R$, opcional) e o segundo aparelho.</summary>
[Collection("api")]
public class ClienteTests(ApiDeTeste api)
{
    [Fact]
    public async Task Guarda_altera_e_apaga_o_valor()
    {
        var http = (await api.NovaConta()).Http;

        var criado = await http.Post("/api/clientes", new { nome = "Carla Valor", celular = "16988885555", valor = 349.9m });
        Assert.True(criado.Status == HttpStatusCode.Created, criado.ToString());
        Assert.Equal(349.9m, criado.Decimal("valor"));
        var id = criado.Texto("id");

        var alterado = await http.Put($"/api/clientes/{id}", new { nome = "Carla Valor", celular = "16988885555", valor = 120m });
        Assert.Equal(120m, alterado.Decimal("valor"));

        // Vazio: o cliente fica sem valor
        var vazio = await http.Put($"/api/clientes/{id}", new { nome = "Carla Valor", celular = "16988885555" });
        Assert.Equal(JsonValueKind.Null, vazio["valor"].ValueKind);

        var negativo = await http.Post("/api/clientes", new { nome = "Valor Negativo", celular = "16988886666", valor = -1m });
        Assert.Equal(HttpStatusCode.BadRequest, negativo.Status);
    }

    [Fact]
    public async Task Guarda_o_segundo_aparelho()
    {
        var http = (await api.NovaConta()).Http;
        var criado = await http.Post("/api/clientes", new
        {
            nome = "Davi Dois", celular = "16988887777", item = "Purificador", item2 = "Filtro de entrada", marca2 = "Acqua", modelo2 = "FX-2",
            valor2 = 89.5m,
        });
        Assert.True(criado.Status == HttpStatusCode.Created, criado.ToString());
        Assert.Equal("Filtro de entrada", criado.Texto("item2"));
        Assert.Equal("Acqua", criado.Texto("marca2"));
        Assert.Equal("FX-2", criado.Texto("modelo2"));
        Assert.Equal(89.5m, criado.Decimal("valor2"));
    }

    [Fact]
    public async Task Lista_os_dias_das_mensagens_programadas()
    {
        var http = (await api.NovaConta()).Http;
        // Envio daqui a 3 dias, às 10h (Brasília): o intervalo vira "3 dias" e os seguintes caem de 3 em 3 dias
        var brasilia = TimeZoneInfo.FindSystemTimeZoneById("America/Sao_Paulo");
        var hoje = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, brasilia));
        var envio = TimeZoneInfo.ConvertTimeToUtc(hoje.AddDays(3).ToDateTime(new TimeOnly(10, 0)), brasilia);
        var criado = await http.Post("/api/clientes", new { nome = "Edu Envio", celular = "16988882222", envioEm = envio });
        Assert.True(criado.Status == HttpStatusCode.Created, criado.ToString());

        var de = hoje.ToString("yyyy-MM-dd");
        var ate = hoje.AddDays(10).ToString("yyyy-MM-dd");
        var dias = (await http.Get($"/api/clientes/envios-programados?de={de}&ate={ate}")).Json.EnumerateArray()
            .Select(d => d.GetProperty("data").GetString()).ToList();
        Assert.Equal([hoje.AddDays(3).ToString("yyyy-MM-dd"), hoje.AddDays(6).ToString("yyyy-MM-dd"), hoje.AddDays(9).ToString("yyyy-MM-dd")], dias);
    }

    [Fact]
    public async Task Guarda_substitui_e_mantem_os_lembretes()
    {
        var http = (await api.NovaConta()).Http;
        var criado = await http.Post("/api/clientes", new
        {
            nome = "Lia Lembrete", celular = "16988881111",
            lembretes = new[] { new { data = "2026-12-20", texto = "  Ligar para o cliente  " }, new { data = "2026-12-05", texto = "Levar filtro" } },
        });
        Assert.True(criado.Status == HttpStatusCode.Created, criado.ToString());
        var id = criado.Texto("id");

        // Ao abrir: por data, com o texto sem espaços sobrando
        var lista = (await http.Get($"/api/clientes/{id}"))["lembretes"].EnumerateArray().ToList();
        Assert.Equal(["2026-12-05", "2026-12-20"], lista.Select(l => l.GetProperty("data").GetString()));
        Assert.Equal("Ligar para o cliente", lista[1].GetProperty("texto").GetString());

        // Editar sem mandar a lista: ficam como estão
        var semLista = await http.Put($"/api/clientes/{id}", new { nome = "Lia Lembrete", celular = "16988881111" });
        Assert.Equal(2, semLista["lembretes"].GetArrayLength());

        // A lista que vem substitui a salva
        var trocado = await http.Put($"/api/clientes/{id}", new
        {
            nome = "Lia Lembrete", celular = "16988881111", lembretes = new[] { new { data = "2027-01-10", texto = "Revisão" } },
        });
        var novos = trocado["lembretes"].EnumerateArray().ToList();
        Assert.Single(novos);
        Assert.Equal("Revisão", novos[0].GetProperty("texto").GetString());

        // Tela inicial: os lembretes dos clientes de hoje em diante, com o nome do cliente
        var proximos = (await http.Get("/api/clientes/lembretes")).Json.EnumerateArray().ToList();
        Assert.Contains(proximos, l => l.GetProperty("texto").GetString() == "Revisão" && l.GetProperty("cliente").GetString() == "Lia Lembrete");

        // Lembrete vazio não passa
        var vazio = await http.Put($"/api/clientes/{id}", new
        {
            nome = "Lia Lembrete", celular = "16988881111", lembretes = new[] { new { data = "2027-01-10", texto = " " } },
        });
        Assert.Equal(HttpStatusCode.BadRequest, vazio.Status);
    }
}
