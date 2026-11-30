using System.Net;
using System.Text.Json;
using Orion.Api.Tests.Infra;

namespace Orion.Api.Tests;

/// <summary>Contas pessoais e Calendário: a tabela de datas (de cada pessoa), o rascunho e o sobrenome em Minha conta.</summary>
[Collection("api")]
public class AgendaTests(ApiDeTeste api)
{
    [Fact]
    public async Task Salva_a_tabela_ignora_linhas_vazias_e_guarda_o_rascunho()
    {
        var http = (await api.NovaConta()).Http;

        var vazia = await http.Get("/api/agenda");
        Assert.Equal(0, vazia["itens"].GetArrayLength());
        Assert.Equal("", vazia.Texto("rascunho"));

        var salvos = await http.Put("/api/agenda/itens", new object[]
        {
            new { data = "2026-12-20", descricao = "  Conta de luz ", valor = 150.5m },
            new { data = "2026-12-05", descricao = "Aluguel", valor = (decimal?)null },
            new { data = "2026-12-06", descricao = "   ", valor = (decimal?)null }, // vazia: ignorada
            new { data = "2026-12-07", descricao = "", valor = (decimal?)null, valorTotal = 300m }, // só o valor total: fica
        });
        Assert.True(salvos.Status == HttpStatusCode.OK, salvos.ToString());
        var itens = salvos.Json.EnumerateArray().ToList();
        Assert.Equal(3, itens.Count);
        Assert.Equal("2026-12-05", itens[0].GetProperty("data").GetString());
        Assert.Equal(300m, itens[1].GetProperty("valorTotal").GetDecimal());
        Assert.Equal("Conta de luz", itens[2].GetProperty("descricao").GetString());
        Assert.Equal(150.5m, itens[2].GetProperty("valor").GetDecimal());

        // A lista que vem substitui a salva
        await http.Put("/api/agenda/itens", new object[] { new { data = "2027-01-10", descricao = "IPVA", valor = 900m } });
        var agenda = await http.Get("/api/agenda");
        Assert.Single(agenda["itens"].EnumerateArray());

        var rascunho = await http.Put("/api/agenda/rascunho", new { texto = "Ligar para o contador" });
        Assert.Equal(HttpStatusCode.OK, rascunho.Status);
        Assert.Equal("Ligar para o contador", (await http.Get("/api/agenda")).Texto("rascunho"));

        // Cada pessoa vê só a sua agenda
        var outra = (await api.NovaConta()).Http;
        Assert.Equal(0, (await outra.Get("/api/agenda"))["itens"].GetArrayLength());
    }

    [Fact]
    public async Task Guarda_o_sobrenome_em_minha_conta()
    {
        var http = (await api.NovaConta()).Http;
        var conta = await http.Get("/api/conta");
        var nome = conta.Texto("nome")!;

        var salvo = await http.Put("/api/conta", new { nome, sobrenome = " Souza ", telefone = "" });
        Assert.True(salvo.Status == HttpStatusCode.OK, salvo.ToString());
        Assert.Equal("Souza", salvo.Texto("sobrenome"));

        var semSobrenome = await http.Put("/api/conta", new { nome, telefone = "" });
        Assert.Equal(JsonValueKind.Null, semSobrenome["sobrenome"].ValueKind);
    }
}
