using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Microsoft.Win32;
using System.Text.RegularExpressions;

namespace PhotoZone {
static class StyleKit{
    public static SolidColorBrush Color(string hex){return (SolidColorBrush)new BrushConverter().ConvertFromString(hex);}
    public static readonly Brush Ink=Color("#142D40"),Muted=Color("#456178"),Green=Color("#026754"),Ice=Color("#ECF4F6"),Line=Color("#C4D2DC");
    public static TextBlock Label(string text,int size=14,bool strong=false){
        return new TextBlock{Text=text,FontSize=size,TextWrapping=TextWrapping.Wrap,Foreground=strong?Ink:Muted,
            Margin=new Thickness(0,4,0,6),FontWeight=strong?FontWeights.SemiBold:FontWeights.Normal};
    }
    public static Button ActionButton(string title,Action action,bool primary=false){
        var button=new Button{Content=title,MinHeight=34,Padding=new Thickness(12,5,12,5),FontWeight=FontWeights.SemiBold,
            Margin=new Thickness(0,4,7,4),BorderBrush=primary?Green:Line,Background=primary?Green:Brushes.White,Foreground=primary?Brushes.White:Ink,Cursor=System.Windows.Input.Cursors.Hand};
        button.Click+=delegate{action();};
        return button;
    }
    public static WrapPanel Row(params UIElement[] controls){
        var row=new WrapPanel();foreach(var c in controls)row.Children.Add(c);return row;
    }
    public static ComboBox Select(object[] items,int index){
        return new ComboBox{ItemsSource=items,SelectedIndex=index,MinWidth=200,Padding=new Thickness(9,6,9,6),Margin=new Thickness(0,3,8,5)};
    }
    public static CheckBox Check(string text,bool state=false){
        return new CheckBox{Content=new TextBlock{Text=text,TextWrapping=TextWrapping.Wrap},IsChecked=state,Foreground=Ink,Margin=new Thickness(0,6,10,6)};
    }
}
}
