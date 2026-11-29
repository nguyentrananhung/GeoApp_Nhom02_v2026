namespace GeoApp.Core.Exceptions;

/// <summary>Cây exception chung của ứng dụng (không dùng catch rỗng).</summary>
public abstract class GeometryException : Exception
{
    protected GeometryException(string message) : base(message) { }
}

public sealed class InvalidInputException : GeometryException
{
    public InvalidInputException(string message) : base(message) { }
}

public class EmptyPointSetException : GeometryException
{
    public EmptyPointSetException() : base("Tập điểm rỗng: cần ít nhất 3 điểm không thẳng hàng.") { }
    protected EmptyPointSetException(string message) : base(message) { }
}

/// <summary>
/// Ném khi tập điểm có ≥ 3 phần tử nhưng tất cả thẳng hàng —
/// không thể tam giác hóa Delaunay hay tính bao lồi có diện tích.
/// Kế thừa EmptyPointSetException để code cũ bắt EmptyPointSetException vẫn hoạt động.
/// </summary>
public sealed class CollinearPointsException : EmptyPointSetException
{
    public CollinearPointsException()
        : base("Tập điểm thẳng hàng: không tồn tại tam giác hóa Delaunay hay bao lồi có diện tích.") { }
}

public sealed class NonConvergenceException : GeometryException
{
    public NonConvergenceException(string message) : base(message) { }
}

public sealed class GeometryExceptionInvalidOperation : GeometryException
{
    public GeometryExceptionInvalidOperation(string message) : base(message) { }
}

public sealed class GeometryExceptionDivideByZero : GeometryException
{
    public GeometryExceptionDivideByZero() : base("Chia cho 0 trong phép toán hình học.") { }
}
