// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
using Microsoft.AspNetCore.Components;

namespace MapCairnBlazor.Client;

/// <summary>The view the map stopped on. Filled from the element's <c>mapcairn-view-change</c> detail.</summary>
public class MapViewChangeEventArgs : EventArgs
{
    public double Lat { get; set; }
    public double Lng { get; set; }
    public double Zoom { get; set; }
}

/// <summary>A click or tap on the map. Filled from the element's <c>mapcairn-click</c> detail.</summary>
public class MapClickEventArgs : EventArgs
{
    public double Lat { get; set; }
    public double Lng { get; set; }
}

/// <summary>What went wrong. Filled from the element's <c>mapcairn-error</c> detail.</summary>
public class MapErrorEventArgs : EventArgs
{
    public string Name { get; set; } = "";
    public string Message { get; set; } = "";
}
